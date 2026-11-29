# Shared Reusable Save Data Framework: one envelope, one storage contract, built on what exists

Date: 2026-11-29. Status: draft for Robert. Authority: Robert, 2026-11-29: "build those defaults as a reusable component system for other game save data, and work toward a Shared Reusable Save Data Framework; RFD Game Studio has components built for this; build ON the existing parts, do not replace them."
Inputs read: origin/main `db9b5c09` (`ts/src/engine/shared/persistence.ts`, `saveNamespace.ts`, `saveMigrations.ts`); PR #302 branch `directive/studio-game-framework` (`engine/framework/save.lua`, `tests/test_framework_core.py`, `docs/GAME_FRAMEWORK.md`; not on main yet); `docs/adr/ADR-025-shared-core-many-hosts.md`; the ElderIchor side, branch `origin/docs/silent-collab-demo` of BitCraftLab (`docs/superpowers/specs/2026-11-29-silent-collab-demo-design.md` section 13 and `docs/directives/Silent_Collab_6_Space_Store_Directive.md`).
Everything below is a proposed decision with a reverse recipe. Nothing here changes a game.

## 1. Purpose

Games in this studio save in three unrelated ways, and a fourth is about to appear (the shared garden plots in ElderIchor). This spec defines ONE save format and ONE storage contract that every host (browser, server, handheld) can implement, so a game written once saves the same way everywhere and a new game gets saving, migration, corruption detection, export and delete for free. Step 1 delivers formats and storage adapters only, on the modules that exist.

## 2. Non-goals

- No game is rewritten or re-keyed. Existing saves keep loading unchanged.
- No accounts, cookies, OAuth, sync UI or privacy screens are built in step 1 (layers 3 to 5 are specified here, built later).
- No new runtime or language (ADR-025 stands: shared core, many hosts).
- No cloud database. Plain JSON files and localStorage only.
- No player text, names, email or raw IP in any save.

## 3. Inventory of the existing parts

| Part | Where | What it already gives |
|---|---|---|
| `loadSave` / `writeSave` / `clearSave` | `ts/src/engine/shared/persistence.ts:37`, `:51`, `:58` | Never-throwing localStorage read/write; unversioned raw JSON (so old saves load unchanged) or a `{ v, data }` envelope (`:23-35`); stale version goes through an optional `migrate` (`:45`). |
| `registryMigrate` | `persistence.ts:68` | Adapts a migration registry into `SaveOptions.migrate`. |
| `saveKey(gameId, slot)` | `ts/src/engine/shared/saveNamespace.ts:83` | Canonical key `rfd:<gameId>:<slot>:save`; throws on bad parts (`:76` pattern). |
| `createMigrationRegistry` | `ts/src/engine/shared/saveMigrations.ts:106` | Ordered steps N to N+1; returns null on a missing step, a throw, or a downgrade (`:107-120`): never a half-migrated save. |
| `Framework.save` (PR #302) | `engine/framework/save.lua:23` pack, `:34` unpack, `:14` checksum, `:61` reload_plan | The `rfdsave` envelope `{check, magic, payload, version}`; Adler-32 of the payload text computed in floats so every Lua runtime and fengari agree (`:14-21`); refuses unreadable, wrong magic, incomplete, bad checksum, newer version, missing migration (`:36-51`). |
| Save tests (PR #302) | `tests/test_framework_core.py:172` round trip with migration, `:182` refusals, `:193` checksum pinned (`Wikipedia` gives 300286872) | Parity anchors already pinned across lua53, lua54 and fengari. |
| `SpaceStore` + `StoreIO` (ElderIchor, unmerged) | BitCraftLab design doc 13.1; directive `Silent_Collab_6_Space_Store_Directive.md` | Injected `read/write/remove/list`, in-memory and file implementations, atomic tmp+rename, per-file `v`, migrate-on-read, newer-version-is-read-only, unreadable-file-set-aside, retention (30 and 180 days), never-stored list. |

Gap analysis: the TS envelope has no integrity check and no magic; the Lua envelope is not readable by TS; the ElderIchor store has a third envelope (`v` field) and its own migration hook. Three formats, two migration styles, one injected-IO idea shared by only one of them.

## 4. The five layers

### Layer 1: save format (built in step 1)
Decision L1: the canonical format is the Lua `rfdsave` envelope, extended only by documentation, not by fields: `{"check":n,"magic":"rfdsave","payload":"<json text>","version":n}`; `check` is Adler-32 over the UTF-8 bytes of the payload text; envelope keys sorted. Reasons: it already has integrity and a magic, it is the only one with pinned cross-runtime fixtures, and it round-trips as plain text on handhelds.
TS gets a new module that packs and unpacks it with identical refusals. Reads in TS accept THREE shapes, in this order: `rfdsave` envelope; legacy `{v, data}` (what `writeSave` writes today); raw unversioned JSON. So every existing localStorage save loads untouched. Writes stay in the legacy shape until a game opts in by calling the new pack; there is no forced migration of stored data.
Same fixtures, both runtimes: a directory of fixture files (envelope text plus expected outcome) read by one TS test and one Python-driven Lua test. Parity proof is that both produce the identical checksum and identical decoded state for every fixture, including refusal reasons.
Reverse: stop calling the new pack; the legacy shape never went away. Delete the new files; nothing else imports them.

### Layer 2: storage adapters (built in step 1)
One contract, section 5. Adapters: browser local (localStorage over the contract, honouring `saveKey`), server store (the ElderIchor file store IS the server adapter, folded in), handheld file (same file adapter, different root), memory (tests, guests). The ElderIchor `StoreIO` signature is adopted verbatim so its directive and this one produce one interface, not two.
Reverse: adapters are leaf modules; remove them and games keep calling `loadSave` directly.

### Layer 3: ownership (specified, built later)
- Guest: browser only; the help ledger (plot id, kind, date, capped near 50) lives in the guest's own storage adapter; nothing server-side per guest.
- One-tap claim: the server sets a random plot key in a Secure, HttpOnly, SameSite=Lax first-party cookie and refreshes it on each visit. It must be server-set: cookies set from script are capped at 7 days in Safari. The server stores only a hash of the key.
- Optional Google account: store the stable account id only (no name, no email), behind a feature flag until Robert creates the OAuth credentials.
- Optional recovery: one-time private recovery link or QR, shown once.
- Delete-my-plot removes the plot, key hash, IP hash and any archive copy.
This supersedes the ElderIchor G3 wording (key on the device plus recovery phrase) with cookie plus link; see Q3.
Reverse: remove the claim endpoint and flag; guest mode continues to work.

### Layer 4: sync rules (specified, built later)
Never overwrite silently. When two copies differ (browser vs server, or two devices) the host shows both with their last-saved day and totals and the player picks one; the other is kept as a one-step backup until the next save. Equal checksums mean no prompt. A newer-version copy is never downgraded or written over.
Reverse: choose "newest wins" only by a new decision, with the backup kept.

### Layer 5: privacy (specified, built later)
Opt-in notice before anything is saved (what, why, how long). Export (the player downloads the exact envelope). Delete (layer 3). Retention: a keyed IP hash for abuse limits only, kept 30 days (secret rotation destroys older hashes); unvisited plots archived at 180 days; archived plots deleted on request or after a further 180 days. The notice text must follow the constants.
Reverse: constants are config; the notice is regenerated from them.

## 5. The single storage contract

```ts
// ts/src/engine/shared/storeIo.ts (names proposed; the four methods match ElderIchor StoreIO exactly)
export type StoreIO = {
  read(key: string): string | null;
  write(key: string, s: string): void;   // adapters promise atomic replace
  remove(key: string): void;
  list(prefix: string): string[];
};
```
Rules every adapter obeys:
1. Injected, never ambient: a module under `shared/` never touches `fs`, `localStorage` or `fetch` itself; the host passes the functions in (the ElderIchor design cites `GuestRegistry.io` and `AccessIO` as the same idea; their code is unconfirmed here, I read only the design doc).
2. Atomic: file adapters write `<name>.tmp` then rename over the target; a failed write leaves the old file whole. Browser adapter writes one key per save (localStorage sets are atomic per key).
3. Versioning: the stored text is an `rfdsave` envelope; `version` is the game's save version. Older versions migrate in memory through `createMigrationRegistry` (the single migration style; ElderIchor's `migrate(vFrom, obj)` becomes a registry) and are rewritten on the next save. A newer version than the code knows is read-only and left untouched. A migration that fails returns null and never writes.
4. Bad data: a checksum or parse failure never throws into the game; the file is copied aside (`<name>.bad-<n>`) and the slot reads as empty. Reads return null, never throw (same promise as `persistence.ts`).
5. One file or key per save unit (per plot, per slot) so one bad write cannot touch others.
6. Keys: `rfd:<gameId>:<slot>:save` for browser (`saveNamespace.ts`); the same string, with `:` mapped to `/`, as the relative path on file adapters. Unconfirmed: whether ElderIchor's `space/<space>.json` and `plots/<keyHash>.json` layout maps onto this; recommendation is that the garden uses `gameId=garden`, slot=`<keyHash>`.
7. What is NEVER stored: names, email, free text, raw IP, the raw plot key or recovery link, per-guest records on the server, session or stream ids, positions tied to a person, device fingerprints. A test scans every written fixture and adapter output for non-allowlisted field names (the ElderIchor directive already requires this).
`SpaceStore` becomes a domain layer ON TOP of this contract (traces, plots, help totals, archive); it keeps its own interface but reads and writes only through `StoreIO` and the envelope. That is how its directive and this one converge.

## 6. Fixture strategy: proving TS and Lua parity

Fixtures live in `tests/fixtures/save/` as paired `<name>.save` (envelope text, exact bytes) and `<name>.expect.json` (outcome: `ok` true with `state` and `from_version`, or `ok` false with `reason`). Cases: round trip v1; v1 migrated to v2; unicode payload (checksum over bytes); empty object; large payload (65521 modulus wraps); edited payload (bad checksum); wrong magic; incomplete envelope; newer version; missing migration; not JSON; the pinned `Wikipedia` checksum 300286872; plus legacy `{v,data}` and raw JSON cases that only TS must accept (marked `ts_only`). The TS test and the Lua test both iterate the directory and assert the same expectation, so drift in either runtime fails one of them. Lua runs on lua53, lua54 and fengari through the existing `backend` fixture in `tests/test_framework_core.py`.
Known parity risk: JSON number and key-order text must be byte-identical for packed output. The fixtures assert unpack on fixed text (safe) and, for pack, only integer and string payloads; full pack parity for floats is unconfirmed (Q2).

## 7. Adoption plan (later, one game at a time, each its own directive)

| Host | Today | Step |
|---|---|---|
| TS games using `loadSave` (31 files under `ts/src` mention `loadSave` or `writeSave`; the number of distinct games is unconfirmed) | raw or `{v,data}` in localStorage | Keep working untouched; a game opts in by swapping to the envelope pack; no key change. |
| Lua framework games (PR #302) | `Framework.save` | No format change; hosts gain `StoreIO` adapters instead of hand-rolled file calls. |
| ElderIchor garden (BitCraftLab) | its own `v` file | `spacestore.ts` rebuilt over `StoreIO` plus envelope; its directive amended before it runs. |
| Handheld | none yet (unconfirmed) | File adapter over the host's file API. |

## 8. Risks

- PR #302 is not on main: step 1 depends on it for `save.lua` and its tests. Mitigation: the directive starts only after #302 merges.
- Checksum drift on non-ASCII text between runtimes (bytes vs UTF-16). Mitigation: fixtures include unicode; spec mandates UTF-8 bytes.
- Two repos define storage. Mitigation: ElderIchor's `StoreIO` signature adopted verbatim; amend its directive before it runs.
- The cookie claim needs a server and TLS; none exists in step 1. Specified only.
- Adler-32 detects accidents, not tampering; players can edit saves. Acceptable for single-player; never use it for anything ranked or shared (leaderboards stay server-validated).

## 9. Decisions (proposed, each reversible; no D numbers assigned)

| Local | Decision | Reverse |
|---|---|---|
| S1 | Canonical format is the `rfdsave` envelope; TS reads three shapes, writes legacy until opted in | Stop calling the new pack |
| S2 | One storage contract = ElderIchor `StoreIO` (4 methods), injected | Revert to per-site IO |
| S3 | SpaceStore is a domain layer over StoreIO | Keep its own IO (back to two contracts) |
| S4 | Guests browser-only; server holds no per-guest record | New privacy review |
| S5 | Claim by server-set Secure HttpOnly SameSite=Lax cookie, refreshed each visit | Remove claim endpoint |
| S6 | Google id optional, flagged off until OAuth credentials exist | Leave flag off |
| S7 | Conflicts always ask; backup kept one step | Newest-wins by a new decision |
| S8 | Notice before save; export; delete; 30-day IP hash; 180-day archive | Change constants, regenerate notice |

## 10. Open questions (each with a recommendation)

- Q1. Is `rfdsave` really the canonical envelope rather than a new one? Recommend yes (S1): it exists, is tested on three runtimes, and avoids a fourth format.
- Q2. Float and key-order parity on pack? Recommend step 1 asserts pack only for integer and string payloads, and unpack parity for all; revisit before any game stores floats in saves (the Lua RNG state is floats, so check first).
- Q3. Cookie plus recovery link versus the ElderIchor recovery phrase (its Q9)? Recommend the cookie plus one-time link/QR (Robert's 2026-11-29 direction), and amend the ElderIchor garden text; drop the six-word phrase.
- Q4. Where does the shared module live: Studio only, or a package ElderIchor imports? Recommend Studio owns spec and fixtures; ElderIchor vendors the small envelope module and runs the same fixtures until a package is justified. Whether a cross-repo package is wanted is unconfirmed.
- Q5. Should TS refuse a newer-version legacy `{v,data}` save? Recommend yes, return null as today (no downgrade).
- Q6. Browser quota (about 5 MB)? Recommend a per-save size cap of 256 KB with an explicit refusal, never silent truncation.
- Q7. Keep a pre-migration backup? Recommend one `.pre-v<n>` copy on file adapters; skip on browser.
- Q8. IP-hash secret rotation period? Recommend every 30 days, matching retention.

## 11. Ladder

Step 1 (directive `Shared_Save_Framework_1_Formats_And_Adapters_Directive.md`): envelope in TS, fixtures in both, `StoreIO`, memory, browser and file adapters. Step 2: ElderIchor SpaceStore rebuilt over it. Step 3: ownership endpoints and flag. Step 4: conflict UI. Step 5: privacy notice, export, delete. Then games adopt, one per directive.
