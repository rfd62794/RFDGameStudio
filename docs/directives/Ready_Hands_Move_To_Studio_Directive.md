# Move Ready Hands from Elder Ichor into the Studio: smallest working step first (Size L, split into jobs)

**STATUS: DRAFT.** Not queued, not approved, not dispatched. No queue block on purpose. The owner promotes it.

**Depends on:** `docs/adr/ADR-025-shared-core-many-hosts.md` (crossing checklist, groups A/B), `docs/adr/ADR-034-slow-conversion.md` (one shared piece per job, second project must need it), `docs/adr/ADR-037-reuse-first-studio-standard.md`, ROADMAP "Shared core" items "Land the open review work" and "Crossing A1". **Read first:** `AGENTS.md` §"Layers, hosts and crossings"; Elder Ichor `AGENTS.md` §"Moving code to RFD Game Studio"; `docs/reuse/INVENTORY-ENGINE-GAMES-HOSTS-2026-12-05.md`; `docs/reuse/PREFAB-FORMAT-PROPOSAL-2026-12-06.md`.

Facts below about Elder Ichor were read from `rfd62794/elderichor` branch `integrate/next` at `d9e49679` and from open PR #369 on 2026-12-06. Anything not read is listed in §9.

## 1. Why this exists

The owner wants Elder Ichor's demos to come into the Studio over time and their code split into reusable components. Ready Hands (arcade camp defence) is the first demo. ADR-034 forbids a bulk move, so this directive fixes the order and the first small job, and leaves the rest as named later jobs.

## 2. Where things stand

- Ready Hands in Elder Ichor: `games/ready-hands/` (`src/`, `data/`, `test/`, `server.mjs`, `index.html`, `viewer.html`) plus shared kit files under `agents/lib/`. Camp Defence S1 is merged (PR #319). S2 (economy and dusk plan panel) is **open draft PR #369**. S3 to S5 are design only.
- The Studio has no landing place yet. `packages/kit3d/` does not exist, `docs/ENGINE_KIT_PROVENANCE.md` is not on `main` (written on branch `docs/kit-provenance`, not merged) and `ts/tests/test_kit_private_terms.ts` is not in `ts/tests/`. `ts/src/engine/kit/` holds only `plots.ts`.
- ADR-025 group B ("Lantern Run, Herding and Ready Hands") comes after group A (`logic/rng.js`, `gridpath.js`, `engine-loop.js`, `engine-stage.js`, `boxmodels` and friends, with Lantern Run as consumer). Ready Hands therefore cannot move before Crossing A1.
- Every Elder Ichor file Ready Hands loads is a classic script (an IIFE setting a `Bcl*` global plus `module.exports`), not TypeScript. Under ADR-025 they go to `packages/kit3d/`, not `ts/src/engine/kit/`. The `Bcl` prefix becomes `Rfd` on the way in.
- A file scan of the 20 files in `KIT_FILES` found no SpacetimeDB, `worldport` or `stdb-adapter` names. The game's own boundary test (`games/ready-hands/test/boundary.test.mjs`) already enforces that for the game side. Several kit files carry town references in comments or data reads (touchctl, firefx, particles, movepad, boxmodels); those need a scrub and the private-terms guard, not a rewrite.

## 3. What PR #369 changes about the order

#369 is a clean, mergeable draft (24 files, +445/-47). It edits `agents/lib/readyhands.js`, adds `agents/lib/campbank.js` (new `BclCampBank` global), and edits `games/ready-hands/src/{sim,data,main,kit-node,kit-web}.js`, `server.mjs` (`KIT_FILES`), the data JSON and tests. It does **not** touch `daycycle.js`, `weaponstyles.js`, `tunepanel.js` or the other kit files. No other open Elder Ichor PR touches Ready Hands, Herding, Lantern Run or those kit files (draft #181, "do not merge", changes about 25 files: `agents/host.ts`, `agents/lib/{hands,sound,yardlife,yardlook}.js`, `content/models/paddock-yard.json`, `content/village/{particles,world}.json`, tests, tools and review images; none of them is in `KIT_FILES` or `games/ready-hands/`, but its `content/models/` change sits next to ADR-025's crossing scope and should be rechecked when a models job starts).

Rule from ADR-025 and Elder Ichor `AGENTS.md`: once a file crosses, it is changed in the Studio, not in Elder Ichor. If `readyhands.js` or `campbank.js` crossed first, S2 would be stranded and S3 to S5 (which keep editing them) would have to be redone.

**Order:** (1) Elder Ichor owner reviews and merges #369 on its own track. (2) Studio prerequisites and Crossing A1 proceed in parallel; they do not need #369. (3) Until #369 merges, `readyhands.js`, `campbank.js`, `sim.js`, `data.js`, `kit-*.js` and `KIT_FILES` are **frozen for this work**: nothing here copies, renames or deletes them. (4) After #369 merges, take its post-merge versions; never rebase #369 onto a crossing. (5) Ideally wait for S3 (towers, villagers, a new `campdefence.js`) to settle the shape of `readyhands.js` before crossing it. This directive does not merge, edit or comment on #369. One note for the #369 reviewer: it adds a new `Bcl` global (`BclCampBank`) in a file destined for group B, which Elder Ichor `AGENTS.md` rule 5 asks to avoid. That is a reading of the rule, not a finding.

## 4. Scope: jobs in order (each is its own directive when promoted)

**Job 0 (prerequisite, not Ready Hands).** Land `docs/ENGINE_KIT_PROVENANCE.md` and the private-terms guard on `main`, then do Crossing A1 exactly as ROADMAP describes (the four classic-JS files and Lantern Run into `packages/kit3d/`, guard extended to that folder). It creates `packages/kit3d/`, proves the `Bcl` to `Rfd` rename and the locked-copy mechanism AGENTS.md calls ADR-027 (note: no ADR-027 file is on `main`; ADR-028 says it is in use on another branch, so the owner confirms it before Job 0). Done when Lantern Run's tests pass in the Studio from a clean checkout.

**Job 1: the smallest Ready Hands step.** Cross exactly one file with its test: `agents/lib/daycycle.js` (52 lines, 2,701 bytes, no dependencies, dt injected, unchanged by #369) with `agents/test/daycycle.test.ts`, as `Rfd`-prefixed `packages/kit3d/daycycle.js`. Record it in the provenance file when planned, dates as each stage happens. Consumer: Ready Hands, through the locked generated copy back in Elder Ichor at one pinned Studio commit, then Elder Ichor deletes its own copy (A2 pattern). **Open question for the owner:** ADR-034 says a project converts a piece only when a *second* project needs it, while ADR-025 asks for a *named consumer*. `daycycle.js` has one known user, Ready Hands. The owner confirms that the named consumer is enough, or picks another first piece. Do not start Job 1 until that is answered.

**Job 2 and later (named, not started).** Each crosses at most one shared piece, inside work already being done on Ready Hands: `weaponstyles.js`, `tunepanel.js`, then the camera and input kit (`touchctl`, `orbitcam`, `movepad`, `campointer`, `followcam`, `spiritcam`), then particles and effects (`particles`, `effects`, `firefx`), then `charmodel`, `charrig` (`boxmodels` is already ADR-025 group A, so it crosses with or before them; the owner confirms which), then `readyhands.js` and `campbank.js` after #369 and S3, then the game itself (group B: `games/ready-hands/` as a Studio game with a catalog entry). About 15 of these files are in no ADR-025 group today; the owner assigns groups when each job is written.

## 5. What moves and what stays

Moves (in the jobs above): the pure logic files `readyhands`, `daycycle`, `weaponstyles`, `tunepanel`, `campbank` (after #369), the kit files the game loads, and finally the game's own `src/`, `data/`, `test/`, `index.html`, `viewer.html`, `style.css` and `server.mjs`. The game's data (`cycle`, `effects`, `game`, `targets`, `waves`, `weapons`, `words`, and `camp` after #369) is the first candidate for the prefab format in `docs/reuse/PREFAB-FORMAT-PROPOSAL-2026-12-06.md`, only after the code moves.

Stays in Elder Ichor (or is separated there first): town data and tooling the game reads or is served with (`content/village/fire.json`, `particles.json`, `games.json`, `content/ui/move-pad.*`, `content/ui/tiles/ready-hands.webp`, `content/models/*.json`), `tools/publish/games.mjs` rows, `tools/gate/browser.mjs`, and the town code Ready Hands does not use (`planart.js`, `actionq.js`, `actiontarget.js`, `autogather.js`, `creatures.ts`, `combat.ts`). A file that names SpacetimeDB, `worldport`, `stdb-adapter` or the town page's state cannot cross: separate it in Elder Ichor first. Models and data that move must be checked against the crossing checklist (no upstream names or numbers).

## 6. Tests

- Before and after each job: the Elder Ichor suites that cover the piece, run unchanged. Shared parts: `cd agents && node --import tsx --test test/<piece>.test.ts`. Game: `cd games/ready-hands && npm test` (16 `*.test.mjs` files plus a `helpers.mjs`, `node --test`, Node 22).
- In the Studio: the piece's test travels with it and passes from a clean checkout (checklist item 4). The Studio uses vitest for `ts/`; for classic JS in `packages/kit3d/` the runner is decided in Job 0 (node:test is the least new tooling because the tests already use it). The private-terms guard passes over `packages/kit3d/`. Do not decode its patterns anywhere.
- A byte-identity check: the generated copy in Elder Ichor equals the Studio file at the pinned commit (the locked-copy checksum test AGENTS.md attributes to ADR-027, whose file is not on `main`).
- All commands are `node`/`npm`/`git`. **No new Windows-only scripts.** `tools/gate/gate.sh` and `tools/publish/playground.sh` in Elder Ichor are bash; new scripts here are Node or POSIX shell, and the directive's job notes give the plain commands.

## 7. Browser check

After a job that changes what the game loads, run the game's two browser tests (`browser.test.mjs`, `demo-browser.test.mjs`; they use Chromium through `tools/gate/browser.mjs` and skip with a reason if none launches) and then load the game page once in Chromium, play to dusk and back, and confirm no console errors. Record the Chromium build and a screenshot. A skipped browser test is **not** a pass; report it as unchecked. Do not claim a device: say "expected" or "emulated" unless there is proof on the reference device.

## 8. Rollback

Each job is one revert in the Studio and one revert in Elder Ichor. Before the Elder Ichor side deletes its copy, the old file stays in git history at a recorded commit. Rolling back = revert the Elder Ichor "switch to Studio copy" commit (restoring the file and `KIT_FILES`), then revert or park the Studio commit. Elder Ichor's own game keeps working at every step because the pinned copy is verified before the old file is deleted. Never delete a source file until the Studio copy passes its tests and the browser check.

## 9. What NOT to do

- This directive changes docs only. Do not change, push or comment on anything in `rfd62794/elderichor`, including PR #369.
- No bulk moves, no more than one shared piece per job (ADR-034), no copying git history, no new `Bcl` globals, no new Windows-only scripts, no queue status changes, no merges.
- Do not translate anything to Lua (ADR-010, ADR-013). Do not create `packages/kit3d/` or `hosts/` files except under the job directive that names them.

## 10. Not checked

No test was run; no browser was launched. Elder Ichor file contents were read by header and grep only; PR #369's file list and body were read, its diff was not. The Studio `ENGINE_KIT_PROVENANCE.md` and private-terms guard do not exist here so their exact checklist wording was taken from ADR-025 and the two AGENTS files. `docs/DECISIONS.md` and the Elder Ichor design docs were read only in part.

## Completion criteria (for the owner's review of this draft)

- [ ] Owner answers the §4 Job 1 question (named consumer enough?).
- [ ] Owner confirms the order in §3 (merge #369 first).
- [ ] Job 0 is queued as its own directive.
