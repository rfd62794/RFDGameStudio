# mutant_battle_ball direction (2026-10-04)
## What it tried to be
A parts-built 2v2 mutant sports-combat game: assemble mutants from body parts, field a squad, carry the ball to the end zone, salvage the fallen, buy and equip in a shop. Certified as a Lua 2v2 sport in "Phase 2v" (`4fab1373`, 2026-06-27), migrated to production TS-native with steering movement in `178c006b` (08-14; the Lua source is deliberately preserved and a test asserts it, `ts/tests/test_mbb_ts_native_migration.ts`). Match degeneracy fixes followed (`cb86bf79`, 08-14), then Brand/Quality/Cyber-Organic mechanics (`8198f66c`, 08-15) and "Neo Battlopolis" Body Part Synergy with a six-Brand Trinity (`42cbc78e`, 09-29). Intent drifted from "a sport game" toward "a creature-collector systems playground": mechanics depth keeps growing while the player-facing loop stays small.
## Where it is now
- Most developed demo in the group: 3,242 lines of ts/tsx in `ts/src/games/mutant_battle_ball`, simulation split into `mbb*` modules, 52 commits touching the dir, 11 `test_mbb_*.ts` files, `build:mutant_battle_ball` exists.
- Loop works: title, tabs Roster / Workshop / Match / Shop / Infirmary (`App.tsx`).
- Squad is hardcoded to the first two mutants: `activeSquad: [roster[0], roster[1]]` (`App.tsx:70`).
- `InfirmaryTab.tsx` is a stub: a heading and "Manage injured mutants." (13 lines, props unused).
- Balance debt: parts-summing gives stats 2-3x flat stats, "first item to address" (`ROADMAP.md:61-66`, `docs/DIRECTION.md:55`); flaky symmetry tests recorded (`docs/directives/RFDGameStudio_PipelineAudit_Phase1_Directive.md:259`).
- No save/persist in `App.tsx` (grep found none); a Lua copy of the sim sits in `games/mutant_battle_ball/`.
## Player experience today vs the target
First 60 s: title, New Game, a roster of mutants, then Match. Best moment: watching two parts-built mutants play out a match with ball arcs and tackles (MatchCanvas, 499 lines). Biggest turn-off: three of five tabs are either a stub (Infirmary) or build-then-lose-everything (no save), and you cannot choose who plays. Progress: shop and workshop exist but nothing persists. Way back: shell control and "Arcade" link.
## Verdict
**TRIM.**
1. A visible stub tab (Infirmary) and a deferred overhaul (OEM, Gravekeeper tiers) make the game look finished-in-name only; cutting what is empty comes before adding more.
2. The sim is the asset and is well tested; the player-facing surface needs three real fixes (squad pick, balance, persistence), not new systems.
3. Roadmap already queues these in order; this adopts that order and stops mechanics growth until they land.
## Replan
1. TRIM (S). CUT: the Infirmary tab from navigation (stub, nothing behind it; restore when built); the Gravekeeper/OEM/new-brand wish list from near-term scope (reason: depth without a persisted loop). ADD: nothing. Verify: tab list in a screenshot; `npx vitest run tests/test_mbb_*` still green.
2. Fix numbers (M). ADD: stat normalization so parts sum to the flat-stat range; de-flake the two symmetry tests (seed them). CUT: nothing. Verify: `cd ts && npx vitest run tests/test_mbb_*` three times green; balanced-speed match scores nonzero.
3. Make it a game (M-L). ADD: squad selection in RosterTab, persist roster/credits via the shared persistence module (ADR-014), then build the Infirmary for real (repair downed mutants). Verify: pick a different pair, reload, state restored; Playwright cold-load smoke to first match in 60 s.
## First three directives
1. mutant_battle_ball: hide the Infirmary stub tab and add a test that nav lists only built tabs. S. Depends: none.
2. mutant_battle_ball: normalize parts-summing stats; seed the two flaky symmetry tests. M. Depends: none.
3. mutant_battle_ball: squad selection plus persistence of roster and credits. M. Depends: 2.
## Open question for Robert
None. Default: keep the preserved Lua copy as is (the migration test requires it); no new brands until phase 3 lands.

## Corrections (2026-10-04, measured while writing the directives)
- Combat stats are already normalized: `ts/src/games/mutant_battle_ball/statsMapper.ts` divides power, endurance, cyber armor and aggression by 6 before the combat system sees them. Replan step 2 became only seeding the symmetry test file (`Mbb_Seed_Symmetry_Tests_Directive`); speed and the disposal skills are passed un-normalized by design.
- The starter roster has exactly TWO mutants (`starter_mutants` in `games/mutant_battle_ball/data.yaml`) and nothing adds a third, so squad selection has nothing to choose between. Replan step 3 became persistence only (`Mbb_Save_Progress_Directive`); squad pick returns when the roster can grow.
- Of the two 'flaky' tests the pipeline audit named, `test_symmetric_opportunity_post_fix` was already seeded; the whole `test_mbb_match_rendering_point_cap_symmetry.ts` file was not and is seeded by the directive above. The Infirmary stub is hidden by `Mbb_Hide_Infirmary_Tab_Directive`.

```yaml direction
version: 1
answered: 2026-11-17 robert-claude
purpose: 'A parts-built 2v2 mutant sports-combat game: assemble mutants from body parts, field a squad, carry the ball to the end zone, salvage the fallen, buy and equip in a shop.'
done_when:
- 'A completed match can yield a salvage recruit, growing the roster beyond the two starters, and the recruited roster survives the versioned save.'
- 'Once a third mutant exists, the player chooses exactly two healthy mutants for the active squad.'
- 'Injury consequences and the real Infirmary land together, so no release strands an injured mutant without recovery.'
- 'Player/opponent speed and health imbalance is measured with seeded aggregate matches before any normalization or opponent scaling is chosen.'
do_not: []
audience: players
hours_per_week: 1-3
stakes: medium
```

## Settled direction 2026-10-11 (Robert)

The persistence, hidden Infirmary stub, and seeded symmetry work described above have landed. The next product arc is **grow the roster, then make the roster matter**:

1. A completed match can yield a salvage recruit, growing the roster beyond the fixed two starters.
2. Once a third mutant exists, the player chooses exactly two healthy mutants for the active squad.
3. Injury consequences and the real Infirmary land together, so no intermediate release strands an injured mutant without recovery.
4. The remaining player/opponent speed and health imbalance is measured first with seeded aggregate matches. The evidence determines whether to normalize player-side effective stats or scale opponent data; do not choose by intuition.

Engineering boundaries:

- Preserve `calculateStats` as the raw parts-summing and modifier pipeline.
- Keep recruitment, squad selection, injury transitions, and balance policy in separate modules/functions.
- Preserve the Lua source required by migration tests.
- Do not add brands, OEM tiers, Gravekeeper systems, or other collection depth until this loop is complete.
- Every milestone must keep `cd ts && npx vitest run tests/test_mbb_*` green; the verified baseline on 2026-10-11 is 13 files and 210 tests.