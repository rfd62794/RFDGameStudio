# Grok WIP recovery: stranded draft PRs captured into the queue (Size S, docs only)

**Depends on:** none. Recovery bookkeeping; it changes no source file and merges nothing.

**Why this exists:** grok-overseer (external builder via grokbot) is down for a while. Its open
draft PRs are work in progress that no one finishes unless they are captured as queued
directives. This file records each stranded draft's branch, head, scope, verify state and
disposition so a later builder (or merger, once a slice earns a verdict) can pick it up.
Nothing here is merged by this directive.

## 1. Stranded grok drafts — dispositions

| PR | Branch | Head | Base (stack) | Scope | Remaining work / verify state | Disposition |
|----|--------|------|--------------|-------|-------------------------------|-------------|
| #361 | `grok/scrapyard-playtest-fixes` | `bd245ee1` | `main` (was stacked on #347's directive branch; #347 merged, GitHub already retargeted it) | Miyoo playtest fixes (owner notes 2026-12-03): battle layers for all 30 fieldable parts (18 brand parts were missing → fighters drew with parts absent), wide shot s55→s65 (+18%), Junk Queen beat placed on a trash heap. New test: every fieldable part has a pose at every used size. | PR body claims miyoo suite + golden frames green. **Verified: head `bd245ee1` is merged into the release line (local `release/scrapyard-playtest-1205` @`5d15968b`, "Merge PR #361 (head bd245ee)")** — the content shipped to the playtest release line, not main. | **done — closed-superseded 2026-12-05 18:26Z.** Carrier confirmed: open draft PR **#394** (`release/scrapyard-playtest-fixes-1205` → main, created 23:56Z by the claude-duet lane). Keep the branch alive: #364, #366, #374 still stack on it. Do not delete `grok/scrapyard-playtest-fixes` until those retarget or merge. |
| #364 | `grok/scrapyard-tools` | `123e9287` | `grok/scrapyard-playtest-fixes` (#361) | Follow-on A ("fixes as tools for future"): `battle-sizes.json` as the one size/stance setting (rebuild from it is byte-identical to the committed tree + drift test), `sprite_coverage.py` CLI coverage check, `model_sheet.py` contact-sheet generator. | NOT contained in `release/scrapyard-playtest-1205` (checked `git merge-base --is-ancestor`). Body: `test_miyoo_art_tools.py` 5 + battle art tests 11 pass. Needs independent VERDICT pinned to `123e9287`. | **continue-on-branch.** Re-run the named tests on head, get verdict, merge after #361's carrier path to main is settled. |
| #366 | `grok/scrapyard-gallery` | `7eedcd61` | `grok/scrapyard-playtest-fixes` (#361) | Follow-on B: Title > Gallery — scrollable model list, full figure then named parts, L/R pose stepping, not-found parts hidden (shadow only), inside the view contract. | NOT contained in the release branch. Body: miyoo cargo suite pass, screen/story/record pytest pass, 20 golden gallery frames checked. Needs independent VERDICT pinned to `7eedcd61`. | **continue-on-branch.** Same as #364 — verify, verdict, land in stack order. |
| #369 | `grok/scrapyard-beats` | `ef4406c4` | `grok/scrapyard-gallery` (#366) | Follow-on C: gallery "Story beats n" row appears only for seen beats; seen = scene's last picture shown, stored in the record's `heard` set as `story.<scene>` (RECORD_VERSION stays 4 per owner decision); titles/chapters in scenes.yaml, story_path.lua regenerated; `SCRAPYARD_DEV.show_all_beats` dev-only escape. | Body: hosts/core 103/0, screen+story+record+dialogue+zones pytest 892 pass, golden_beats frames viewed. Needs independent VERDICT pinned to `ef4406c4`. | **continue-on-branch**, below #366 in the stack. |
| #370 | `grok/scrapyard-chapters-plan` | `ee00b95c` | `grok/scrapyard-beats` (#369) | Follow-on D, design only: `docs/design/Scrapyard_Chapters_Beats_Pages_Plan.md` — Chapters → Beats → Pages as data, partly pre-scripted fights, gap list, 6-step order, 4 owner questions. | No code, no new story content. Needs only a docs review + verdict. | **continue-on-branch** (cheap: docs review, then land in stack order) — or close if the owner answers the 4 questions differently. |
| #374 | `grok/scrapyard-dialogue-focus-core` | `c568434c` | `grok/scrapyard-playtest-fixes` (#361) | hosts/core only (approved 10:15 PM as a separate lane from the Lua work): per-fighter `dim` 0–100 (clamped to DIM_MOST=80) on battle.mine/theirs; `Canvas::blend_dimmed` scales RGB before alpha mix; absent/0 draws exactly as before (all goldens unchanged). For Dialogue Focus 3.1's speaker spotlight. | Body: hosts/core 105/0, miyoo suites pass; **hosts/pc NOT run** (minifb build can't run on the builder's box) — a follow-up verifier with a PC host build should run it. Needs independent VERDICT pinned to `c568434c`. | **continue-on-branch.** The Lua side of Dialogue Focus 3.1 that consumes `dim` is a separate directive not yet written — file it when this lands. |

## 2. The reviewed-but-gated chain (non-drafts)

The **#365 → #377 → #379–#388** stack is reviewed work, not WIP, and is NOT part of this
recovery's continue list. Its earlier gate is resolved: **#389 (`fix/stale-test-updates`)
merged 2026-12-05T20:43Z and main is green again.** What the chain waits on now is merge
order plus the verify lane: **#365 (`grok/mobile-kit` @`fab7e2af`, base main) gets a clean
re-verify against green main and lands first**; everything stacked on it follows in stack
order, one independent verdict per head.

Chain shape (verified from PR bases, 2026-12-05):

- `#365` mobile-kit (base main) ← `#367` factory-idle, `#368` grainworks, `#371` facility-escape,
  `#372` hok-guest, `#377` studio-ui-framework all stack on `grok/mobile-kit`.
- `#377` studio-ui-framework ← `#382` enroll-systemic-extract, `#386` gameshell-enroll.
- Harvest chain on main: `#379` hud-best-record ← `#380` hud-shake ← `#381` hud-confirm ←
  `#383` hud-sound-prefs ← `#384` hud-share ← `#385` hud-coach ← `#387` hud-toast ← `#388` hud-sfx-recipes.

## 3. Other non-draft grok PRs still open (review lane — listed, not re-dispatched)

| PR | Branch | Head | Note |
|----|--------|------|------|
| #348 | `fix/battle-part-fallback` | `461bd034` | Battle-view stand-in for parts with no battle art. **done — base is already `main`** (GitHub retargeted it when its parent #347 merged; no retarget needed). |
| #359 | `grok/fix-stale-status-and-shelf-tests` | `33aeaa18` | Fixes the same two stale tests #389 fixed (`test_slime_coin_bridge`, `test_demo_status_beta_labels`). **Overlap resolved: #389 merged 2026-12-05T20:43Z, so #359 is likely a no-op** — diff before merging; close if empty. Note: `33aeaa1` is ALSO the head recorded merged into `release/scrapyard-playtest-1205` (merge `8279330f`). |
| #365 | `grok/mobile-kit` | `fab7e2af` | Chain root — see §2. |
| #367 | `grok/mobile-factory-idle` | `6db78eed` | On `grok/mobile-kit`. |
| #368 | `grok/mobile-grainworks` | `386ddc1b` | On `grok/mobile-kit`. |
| #371 | `grok/mobile-facility-escape` | `55689025` | On `grok/mobile-kit`. |
| #372 | `grok/mobile-hok-guest` | `11095f90` | On `grok/mobile-kit`; one-tap guest kingdom (no sign-in). |
| #373 | `grok/studio-css-layer` | `b892cfb8` | Base main. |
| #376 | `grok/miyoo-ship` | `62af321a` | Base main; commit→tested-package one-command ship. |
| #377–#388 | see §2 | | The UI-framework + HUD harvest chain. |

## 4. Other open drafts, not grok WIP (left for the existing queue)

- #298 `directive/animation-skeleton-framework`, #299 `directive/battle-effects`,
  #319 `docs/kit-provenance` — overseer-authored directive/docs drafts, not stranded builds.
  Disposition: leave to the normal queue/review lane.
- #391 `fix/site-kit-v3-tests` → main (draft, 18:24Z) — site-kit v3 unit tests restored.
- #392 `directive/site-kit-contrast-fix` → main (draft, 18:33Z) — directive queuing the
  site-kit v3 light-theme contrast fix.
- #393 `fix/check-ps1-vitest-exitcode` → main (draft, 23:46Z) — check.ps1 fails the gate on
  crashed npx/npm invocations (exit-code fix).
- #394 `release/scrapyard-playtest-fixes-1205` → main (draft, 23:56Z, claude-duet lane) —
  the release carrier for #361's playtest fixes; see §1.

## 5. What a builder does with this

1. **First gate resolved:** #389 merged 2026-12-05T20:43Z and main is green. What remains
   is the verify lane — re-run `ts` affected tests + `uv run pytest` on the chain root
   #365 against green main; the rest of the chain follows in stack order.
2. **#361: done** — closed-superseded 2026-12-05 18:26Z; the carrier to main is draft PR
   **#394** (`release/scrapyard-playtest-fixes-1205` → main, claude-duet lane). When #394
   lands, retarget #364/#366/#374's PRs at whatever branch then carries the playtest fixes
   (their diffs stay valid — they sit on `grok/scrapyard-playtest-fixes` content already
   in the release merge).
3. **#364 → #366 → #369 → #370 → #374:** verify on head, independent verdict each, merge in
   stack order (GitHub retargets as parents land). Never merge a draft; never merge without
   a verdict.
4. **#374 follow-up:** run hosts/pc suite on a box that can build minifb; file the
   Dialogue Focus 3.1 Lua directive that consumes `dim`.
5. This file updates in place as dispositions resolve (queue bookkeeping, same rule as the
   rest of `docs/directives/`).

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | devin |
| Branch | - |
| Base branch | main |

**Status log**
- 2026-12-05 · devin · none → Queued — recovery bookkeeping for grok-overseer's stranded WIP (external builder down). Verified from live refs: #361 head `bd245ee1` IS an ancestor of local `release/scrapyard-playtest-1205` @`5d15968b` (close-superseded); #364 `123e9287` and #366 `7eedcd61` are NOT contained (continue-on-branch). #369/#370 stack below #366; #374 stacks on #361's branch. Reviewed #365→#377→#379–#388 chain gated on #365 re-verify after main unreds (#389).
- 2026-12-05 · devin · Queued — refresh on PR #390 review (no status change): queue block added so the queue service can parse this file; #389 merged 20:43Z and main is green, so the §2/§5 gate is now merge order + the verify lane, not unred; #361 closed-superseded 18:26Z, carrier named as draft PR #394 (`release/scrapyard-playtest-fixes-1205` → main); #348 base is already `main`, retarget instruction removed; §4 now lists the drafts it omitted (#391 site-kit v3 tests, #392 contrast-fix directive, #393 check.ps1 exit-code fix, #394 release).
<!-- queue:end -->
