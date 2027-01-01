# Arcade shell: ElderIchor kit copies

`docs/ENGINE_KIT_PROVENANCE.md` is not on `main`, so these rows live here.

Pin: ElderIchor `4a82c8d33074bd5a90f262caf9f8df01ac16203f` (`integrate/next`). Licence: MIT, same copyright holder. Named consumer: `packages/arcade-shell`.

| Path here | Source | Changes |
|---|---|---|
| `packages/arcade-shell/vendor/elderichor/town-ui-base/**` | `components/town-ui-base` | none |
| `packages/arcade-shell/vendor/elderichor/ctl-scheme/**` | `components/ctl-scheme` | none |
| `packages/arcade-shell/vendor/elderichor/savefile/**` | `components/savefile` | none |
| `packages/arcade-shell/vendor/elderichor/offline-sw/sw.js` | `framework/offline/sw.js` | none |

Sync: `node tools/kit-sync/sync.mjs`. Check: `node tools/kit-sync/sync.mjs --check`.
