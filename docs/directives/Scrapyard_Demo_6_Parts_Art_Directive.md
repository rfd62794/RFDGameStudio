# Scrapyard demo 6: code-drawn sprites for the wave 1 brand parts (Size M)

**Draft.** Not queued, approved or dispatched. Milestone M3.

**Depends on:** `Scrapyard_Demo_4_Content_And_Parts_Directive.md` merged (it fixes the 18 part ids),
and no other builder in `hosts/miyoo`. **Base branch:** `main` after it. If the brand parts are not
in `games/chimera_scrapyard/data.yaml`, STOP and write why.

**Read first:** `AGENTS.md`, `hosts/miyoo/sprites/README.md`, `ts/tools/miyoo-sprites.ts`,
`ts/tools/miyoo-art/`, `ts/tools/miyoo-brand-jobs.ts`, `hosts/miyoo/scripts/sprites.ps1`,
`contact_sheet.py`, `hosts/miyoo/tests/sprites.rs`, `approval.rs`, `hosts/core/src/sprites.rs`,
and "Build budget and art gate" in
`docs/directives/Chimera_Scrapyard_Zones_And_Path_Directive.md`.

## 1. Why this exists

The device draws sprites for 12 parts only. Zones will field Icevault, Trueflame and Quicksilver
parts (18 ids). Each needs the three poses the host uses: `idle`, `beaten`, `triumph`. The art rule is
shapes and maths only, no AI-generated images, and a visual check before anything is packaged.

## 2. Scope

1. `ts/tools/miyoo-art/`, `ts/tools/miyoo-sprites.ts`
2. Generated `hosts/miyoo/sprites/*.png`, `layout.json`, and `sprites/README.md`
3. `hosts/miyoo/scripts/contact_sheet.py`, `hosts/miyoo/tests/sprites.rs`

## 3. The work

1. Register the 18 ids from `data.yaml`, built from the brand shapes already in the art code. Each
   part reads as its slot and brand at device size and differs from the same slot of the other
   brands in silhouette, not colour alone.
2. Every part keeps the canvas, margin, ground line, pivot and anchor rules in the sprite README;
   limbs and heads overlap any torso, including torsos of other brands and scrap.
3. The 12 existing sprites stay byte-identical.
4. Contact sheets: every new part in every pose; each brand's full body; a bounded set of mixed
   bodies that puts every new part beside every torso. Label every figure. Do not build every
   product of parts.
5. Report total sprite bytes on disk and decoded, and the headless load time, before and after.

## 4. What NOT to do

Do not edit `hosts/miyoo/sprites/approved.json`: only the controller records approvals. No imported
or AI-made image, no traced art. No change to host source, screens, games, engine or the web paper
doll.

## 5. Verification

```
powershell -File hosts/miyoo/scripts/sprites.ps1
powershell -File hosts/miyoo/scripts/sprites.ps1 -Check
powershell -File hosts/miyoo/scripts/build.ps1 -Test
uv run --no-project --with pillow==11.3.0 python hosts/miyoo/scripts/contact_sheet.py hosts/miyoo/out/review/sheets
uv run pytest -q -m "not e2e and not slow"
cd ts && npx tsc --noEmit
```

Expected: `-Check` and `-Test` exit 0; sheets are written; pytest reports 0 failed; `tsc` reports
nothing new compared with the base. Packaging is expected to refuse the new sprites until approval, so do not run `-Package`. The
contact sheet command needs `pillow` already cached; if it would download, STOP and report. These
commands come from the sprite README and were not run by the author of this directive.

The full command needs the TypeScript node_modules folder under `ts/`. Without it, collection fails
in `tests/test_game_metadata.py` with `registry export failed` (seen November 29, 2026); if that
happens, STOP and report. Do not install anything.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
- Read nothing outside the worktree. Do not search for a missing file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- No new dependency; scratch only in `.devin-scratch/`.
- Public repository: no secrets, private names, device addresses or machine paths.
- Do not weaken a test. Merging waits for 0 failed and recorded approvals.
- Status row: Review only when every box below is met.

## 7. Completion criteria

- [ ] 54 new layers, rebuild check clean, existing 12 unchanged
- [ ] Sheets listed by file name, plus `checksums.json`
- [ ] Load size and time reported

## Report

Pull request body: sheet file names, weak parts by your own look, size and timing figures.
Controller afterwards: visual check by eye, record checksums in `approved.json` on this branch,
package, then merge. A rejected part goes back with the reason.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | claude |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-12-02 14:16 · agentflow-tick · none → Queued — suggested by heartbeat: Reconcile only: demo 6 sprites appear already built; verify merge state and criteria, do not dispatch a rebuild.
<!-- queue:end -->
