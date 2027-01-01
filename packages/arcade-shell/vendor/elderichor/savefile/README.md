# savefile

A small, dependency-free save component for games: **a versioned envelope, per-game namespaces, migrations, a safe load that never throws and never loses a good save, memory and localStorage backends behind one interface, an autosave scheduler built on the repo's save gate, and a small "earned facts" profile** that lets one demo unlock a cameo from another without ever reading its save.

Design: `docs/design/shared-savefile-plan.md` (Part B). This folder is plan steps 1 to 3. No game uses it yet. Decided by the owner: it lives here, the Studio copies it later with provenance; the shared profile holds no free text.

## Adopt it (10 lines)

```js
import { createRegistry, createStore, createLocalBackend, clean } from "./src/index.mjs";
const registry = createRegistry();
const game = registry.register({
  id: "pond-fisher", version: 1,                       // hyphens become underscores: pond_fisher
  defaults: () => ({ catches: 0 }),
  validate: (d) => ({ catches: clean.number(d.catches, { min: 0, int: true }) }),  // the only place the game decides what is valid
});
const store = createStore({ backend: createLocalBackend(), game });
const { data, status } = store.load();                 // never throws
store.save({ catches: data.catches + 1 });              // never throws; returns { ok, reason, saved }
```

## What it promises

| Case | Result |
|---|---|
| nothing stored | `new`, the game's defaults |
| not JSON, truncated, checksum mismatch, over the size cap | the bad text is set aside in `:bad` (capped 64 KB), the previous good copy `:prev` is used (`recovered`), else defaults (`reset`) |
| another game's envelope under this key | `foreign`: left untouched, saving paused |
| saved by a newer build (data version or envelope format) | `future`: left untouched, runs on `:prev` or defaults **in memory**, saving paused |
| older version | migrated by the game's pure `{from,to,up}` steps, validated after each; a throw, gap or invalid output = `failed`, original untouched, saving paused |
| NaN / Infinity / `undefined` in a value to save | refused (`invalid`), old value kept; a stored `null` goes through the game's validator |
| storage full | drop this game's `:bad`, then `:prev`, retry; else keep playing in memory (`quota`, `saved:false`). Never another game's data |
| storage blocked or missing | memory for this visit, `saved:false` |

Before a write the current value is copied to `:prev` only if it validates; an invalid value never replaces `:prev`. Keys: `rfd:<game>:<slot>:save`, `:prev`, `:bad`. The component builds the key, so a game can only name its own.

## Cross-game rules (cameo unlocks)

1. **Unknown fields are preserved on write.** Top-level payload fields the game's `validate` / `defaults` / `known` do not mention, and unknown envelope fields, are written back unchanged.
2. **An older reader never destroys a newer save.** A newer data version or envelope format is refused and left byte-identical; saving is paused for that store. Old saves always load (forward-only migrations).
3. **Earned facts.** `rfd:shared:profile:save` holds `facts: { <gameId>: { <factId>: boolean | integer 0..65535 } }`. Fact ids are declared by the owning game in `register({facts})`. Any page may **read** (`profile.fact("pond_fisher", "big_catch")`; a page that does not register that game calls `registry.declareFacts(...)` for read-only keys). Only the owner may **write**: `profile.setFact(game, ...)` needs the capability object `register()` returned, a declared id and a matching type. No strings, no free text, 4 KB per game. Unknown facts and profile fields from newer builds are preserved. No game can read another's raw save: the component never builds another game's key. Limit: this stops mistakes and API misuse; code on the same page can always reach `localStorage` itself.

Not built here (later plan steps): panel UI, file export/import, profile UI, shared settings, server backend, classic-script build.

## Autosave

```js
const auto = createAutosave({ store, getData: () => state, createSaveGate: BclSaveGate.createSaveGate, minSpacingMs: 5000 });
auto.attach();            // pagehide / hidden -> one synchronous flush
auto.markDirty();         // on a catch or a stage, not per tick; a flag and one timer
```
Built on `createSaveGate` (`agents/lib/savegate.js`, passed in so this folder imports nothing outside itself; in a page it defaults to the loaded `/savegate.js`). The write runs on an idle callback, never in the frame; a write costing more than `costBudgetMs` (2) widens the spacing (up to 8x) and `stats()` says so. No timers while nothing is dirty.

## Demo card

`node examples/server.mjs` prints a URL. The page injects corrupt, truncated, future-version, wrong-game, over-size, NaN and old-version values, blocks or fills storage, and shows a live status line plus the main, previous and set-aside copies. `test/browser.test.mjs` drives it in Chromium.

## Tests

`npm test` (node 20+; runs `node --test`). The browser test needs Playwright and Chromium and is skipped, and says so, where they are missing. `test/autosave.test.mjs` loads `../../agents/lib/savegate.js`, so run the tests inside the repository.

Files: `src/envelope.mjs` (envelope, checksum, safe parse), `registry.mjs`, `migrate.mjs`, `store.mjs`, `profile.mjs`, `scheduler.mjs`, `status.mjs`, `clean.mjs`, `backends/{memory,local}.mjs`, `index.d.ts`, `config.example.json` (default caps).
