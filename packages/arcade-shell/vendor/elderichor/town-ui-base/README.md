# Town UI base

The shared screen frame for the town UIs, started from the Micro Town HUD. Owner, 2026-12-24: streamline the old live town UI, keep its features as optional components, and "start with a MicroTown Shared Base, and work in the necessary features as they come up."

This folder is step 2 of the Town UI base plan (PR 675). Step 1, the inventory of the old live town page, is `docs/design/town-ui-features.md`. No game uses the base yet; step 4 puts Micro Town on it and keeps the classic HUD.

## What is in it

| File | What it is |
|---|---|
| `src/features.json` | the 413 inventory rows, each with its status and its place in the base. Built from the inventory by `tools/build-features.mjs`; a test fails if the two drift apart. |
| `src/register.mjs` | the plug-in register: optional features, off until turned on, choices kept in storage. |
| `src/shell.mjs` | the shell: the five core slots, the Menu sheet and the More drawer, in the HUD kit's look. |
| `src/town-ui-base.css` | only where the shell's own pieces stand; colours, sizes and radii are the HUD kit's. |
| `src/index.mjs` | `createTownUiBase`, `createTownUiRegister`, `createTownUiShell`, `features`. |
| `examples/` | the demo card (`node examples/server.mjs`) with sample plug-ins, the HUD kit and the shared controls component. |
| `test/` | node tests for the catalog and the register, and a browser test of the demo card at 390x844, 844x390 and 1280x800. |

## Where each inventory row goes

| Status | Rows | Place in the base |
|---|---|---|
| kept | 145 | core, always on screen, in one of five slots by group: movement, context button, pack, map, menu |
| later | 179 | a plug-in behind the **More** drawer, off until someone turns it on |
| own demo | 50 | becomes a demo of its own; listed in owner mode, never turned on inside the town |
| owner tool | 39 | owner-only; listed in More only in owner mode |

Nothing is dropped. Dropping is the owner's call.

## Use it

```js
import { createTownUiBase } from "./components/town-ui-base/src/index.mjs";
const { shell, register } = createTownUiBase({ doc: document, hudkit: RfdHudKit, style, storage: localStorage });
register.register({ id: "quests", title: "Quest tracker", features: [31], mount(host) { /* draw the plug-in */ } });
shell.setContext({ label: "Gather", hidden: false, onClick: () => {} });
shell.attachControls(stage, { scheme: "clickgo", deps: { tap: RfdCtlTap }, onIntent }, RfdControls);
```

The HUD kit (`agents/lib/hudkit.js`) and the shared controls component (`agents/lib/controls.js`) are passed in, so this folder imports nothing outside itself. Without the kit the shell builds the same DOM with the same `hk-*` class names.

A plug-in is `{ id, label (or title), features, button?: { label, onClick }, panel?(host, api) (or mount), needs?: [data names] }`, with an on/off switch that starts **off**. `needs` names data the page gives the shell (`createTownUiShell({ data })`, an object or a function): a plug-in whose data is missing waits (a note, nothing of it runs). A plug-in that throws when drawn or on its button is marked broken (`register.get(id).broken`), says so in its own box, and nothing else changes: `test/faulty.test.mjs` proves the core, the Menu, More and a healthy plug-in keep working beside broken, waiting and off ones.

Register rules: a plug-in names at least one inventory row; every row exists; one plug-in covers one status; kept rows are core and never behind More; own demos never turn on; owner tools turn on only in owner mode.

## Tests

`npm test` (node 20+). The browser tests find a browser the way the rest of the repo does (`tools/gate/browser.mjs`) and are skipped, and say so, where none launches. `TOWN_UI_BASE_CHROME` names a browser binary; `TOWN_UI_BASE_SHOTS` saves screenshots.
