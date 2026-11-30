# Scrapyard rules queue: parts, skills, sets, frames, bot and saves (Size L, nine slices)

**Status: approved to build by the owner (Robert, 2026-11-29: "I approve all recommendations").**
Builder: **Devin** (Robert 2026-11-29: "Put more work on Devin"). One slice per run, in order, each
shipped alone to `integration/scrapyard-demo`. This file holds no story text (the repo is public).

**Depends on:** `integration/scrapyard-demo` containing directives 4 and 5 and the 4b set-balance
rework (`directive/scrapyard-4b-set-balance`). If 4b is not on the base, STOP and write why.
**Base:** `integration/scrapyard-demo`. **Branch per slice:** `directive/scrapyard-rq-<n>-<name>`.

**Read first:** `AGENTS.md`, `docs/superpowers/specs/2026-11-29-chimera-scrapyard-demo-design.md`
(sections 5, 7, 11 and the owner caps), `games/chimera_scrapyard/` (`data.yaml`, `logic.lua`,
`zones.lua`, generated `content.lua`), `scripts/scrapyard_content.py`, `studio/balance_check.py`,
`tests/test_chimera_scrapyard*.py`, `docs/AFFECTED_TESTS.md` if present.

## 0. Rules that hold for every slice

1. **Owner caps do not move:** a set bonus is at most +15 percent; all bonuses together never above
   +20 percent; link bonus at most +5 percent. A slice that needs a cap raised STOPS and reports.
2. **Data first.** New numbers live in `data.yaml`; `content.lua` is regenerated with
   `scripts/scrapyard_content.py` (`--check` must pass). No new battle rule or effect kind unless
   the slice names it.
3. **Never change:** the 12 scrap parts' ids, names or stats; `tests/fixtures/chimera_scrapyard_pinned.json`;
   the tutorial script; `engine/`; Dissonance; `hosts/`; `ts/tools/miyoo-art`. `lua_files` edits are append-only.
4. **Additive API:** no existing public call changes its signature; refusals stay `{state, events}`
   with an `invalid` event.
5. **Tests per slice (core rule: affected tests only on upload, full before merge):** run only
   `scripts/scrapyard_content.py --check`, `tests/test_chimera_scrapyard.py`,
   `tests/test_chimera_scrapyard_parts.py`, `tests/test_chimera_scrapyard_zones.py`,
   `tests/test_tutorial_system.py`, the new tests of the slice, and in `ts/`
   `npx vitest run tests/test_chimera_scrapyard_determinism.ts tests/test_engine_data_schemas.ts`.
   `tests/test_scrapyard_balance.py` takes about 23 minutes: start it ONCE at the end in the
   background and report its result later; never wait on it, never run `tests/test_framework_core.py`
   (over 10 minutes) or the whole suite. 0 failed, nothing newly skipped.
6. **Mail the head** (sha, files, test counts, balance key lines, reused list) the moment the targeted
   tests pass. Reuse before build: list what you reused from other demos in the commit body.
7. **Kid-friendly:** names are plain and cartoon-silly; no franchise names or look-alikes anywhere.
8. **Non-interactive run:** a tool call that needs confirmation ends the run. No install, download or
   fetch. Read nothing outside the worktree. Commit only on the slice branch; no merge, no deploy,
   no history rewrite. Push with `git push origin HEAD:directive/scrapyard-rq-<n>-<name>`; the
   overseer fast-forwards `integration/scrapyard-demo`.

## 1. The slices (in this order)

**Slice selection (the SAME directive is re-dispatched for each next slice):** the slice for this run
is the FIRST slice in this RUN ORDER: 1, 2, 3, 10, 11, 12, 13, 4, 5, 6, 7, 8, 9 (slices 10 to 13 were added later
and run right after slice 3), whose branch `directive/scrapyard-rq-<n>-*` does not yet exist on
the remote AND whose result is not yet on the base (`integration/scrapyard-demo`). Run exactly that
one, then stop. If every slice is done, write "all slices done" and stop. If a slice branch exists but
is not on the base, the overseer is still reviewing it: STOP and say which one.

**1. `rq-1-lr-limbs`: arms and legs fit either side.** Add a slot class (`arm`, `leg`) in data: a part
row gets `slots` listing its allowed slots. Existing builds and the pinned fixture stay valid. Two of
the same part only if owned twice. A move follows the side worn. `check_build`/`equip` accept a
class-compatible slot and refuse others with a reason. Tests: swapped sides, owned-twice, old builds
unchanged, determinism on lupa 5.3, 5.4 and default.

**2. `rq-2-basic-attacks`: one unlimited weak basic attack per part slot.** Beside each signature
move: about 40 percent of its power, same accuracy, no use limit. Heads and chests get their first
damaging move (a small bonk or brace; the chest's signature stays defensive). A destroyed part loses
its basic attack (`usable_now` "part destroyed" already does this). Ram stays the last resort only.
The move menu stays small for a six-year-old: pick a body part, then Basic or Special. Report turns
per fight before and after with `python -m studio.balance_check --seed 1 --sample 20` (aim 10 to 12
turns at the top rung; today 14 to 20); tune the 40 percent, not the caps.

**3. `rq-3-collect-swap-calls`: calls the swap screens need.** Bag listing with allowed slots;
`compare(found, worn)` returning plain numbers; swap between fights (never in a fight); a
found-parts record that the save can keep (a plain table). Additive only. Tests: each call, refusals,
state in and state out.

**4. `rq-4-set-skills`: set and combo skills.** Skills carry `requires` (a brand set count, or named
slot or part combos). A skill is lost the moment a qualifying part breaks. The existing four skills
stay core skills. Within the caps. Tests: gain at 4 set pieces, loss on break, determinism.

**5. `rq-5-wave2-variety`: wave-2 brands and foe variety.** Parts for Prismworks, Mirefaith and
Tidalcapital (data and moves, caps unchanged; theme names original) so those brands exist in play,
and more variety in which parts `rung_foe` wears (seeded; the ladder strength check must still pass,
strengths non-decreasing). `studio.balance_check` must print their theme coverage as present now.
Keep rungs 1 and 2 of Rust Yard gentle for a six-year-old (data only; report what you changed).

**6. `rq-6-animal-sets-ladders`: animal sets, colour themes and two gentle ladders.** Data only,
stats mirroring existing parts, six parts per set (arm and leg interchangeable), art ids
`<theme>_<slot>` (art comes from the laptop). First `sugar_whisker` (kitty), then `patchwork_midnight`,
then `rebel_royals` (crooked crown, patched jacket plates, wrench sceptre; theme: choosing who you
want to be). Each set has 3 alternate colour themes (looks only, no rule effect, named palettes in
data). Set pieces: 2 = small bonus, 4 = set skill, 6 = full bonus, within the caps. Two ladders:
"Midnight Tea Party" (5 rungs, low risk, gentle) then "Pick Your Crown" (short). Cartoon silly-spooky
names.

**7. `rq-7-frames-design`: DESIGN DOC ONLY, `docs/superpowers/specs/2026-11-30-scrapyard-frames-design.md`.**
Owner decided: ANY part on ANY frame. Frames are animal themed: Cat (Whisker), Bear (Bumble), Bunny
(Hopper), Frog (Bounce), Owl (Hoot), Fox (Flick: tall ears, brush tail; themes Ember, Arctic, Silver),
Raccoon (Rummage: mask face, ringed tail, grabby paws, loves salvage; themes Bandit, Cocoa, Neon).
A frame is the chassis chosen first: 2 to 3 stats that differ (core, bag size, one rule-light perk),
six slots stay, a build screen that snaps parts on one at a time, a frame is unlocked by clearing a
ladder, no new battle rule in version one. Colour themes for the bot (data: a few named palettes;
no rule effect). Add a parts-gallery list call (`list_parts(state)` rows: id, name, brand, slot class,
seen, owned). End with open questions, each with a recommendation and how to reverse it.

**8. `rq-8-demo-bot`: `bot_step(state) -> {state, events}`.** Pure, deterministic from the seed,
uses only the same public calls a player uses (build, enter zone, choose a body part and move, repair,
swap). Hand-over mid-fight works (the player's input replaces the next bot step). Test: a seeded
replay gives the same run twice; the bot clears Rust Yard on Easy within the 30-minute run budget.
Mail the signature before you start.

**9. `rq-9-run-and-saves`: directive 8 (path and run) with three save slots.** Follow
`docs/directives/Scrapyard_Demo_8_Path_And_Run_Directive.md`. Saves extend the laptop's autosave
envelope and file layout (the laptop mails it when it lands): do not build a second save path.
STOP and ask if the layout is not yet on your base.

**10. `rq-10-collection-record`: one lasting collection record per device.** A plain table that only
grows and unions across runs and saves: parts DISCOVERED (faced or collected; collected = starred),
characters met, areas open and cleared. Percentage discovered (secrets counted apart and shown as "?").
Calls: `record_get(state)`, `record_merge(a, b)` (pure, commutative, idempotent), `list_characters(state)`,
`area_states(state)` (areas unlock in order), `unlock_check(state)`. Aligned to the save envelope: the
record is a field the save keeps (no second save path). Design source: the laptop's
`docs/design/Scrapyard_Front_Menu_and_Collection_Design.md` (branch `docs/scrapyard-title`; read it once
it is pushed, STOP and say so if it is not on your base). Tests: merge laws (union, idempotent,
commutative), percentage, secrets hidden, areas in order, determinism.

**11. `rq-11-secret-ladders`: secret ladders from data triggers.** Data-driven unlocks: a full brand set
collected, a ladder cleared wearing a full set, all ladders cleared, a percentage reached. They reward
secret characters and alternate skin packs (looks only, no rule effect). Secret entries are hidden as "?"
until earned. Within the caps; no new battle rule. Tests: each trigger, hidden until earned, never counted
in the visible percentage.

**12. `rq-12-nine-areas`: nine areas replace the 4/7/10 ladders (owner approved).** Three acts of three
areas with 3,4,5 / 4,4,5 / 4,5,5 fights; areas open in order; the bosses of areas 3, 6 and 9 are the
three big characters (names from the laptop's design,
`docs/design/Scrapyard_Saves_Areas_and_Frames_Design.md` on branch `docs/scrapyard-title`; STOP and say so
if it is not on your base). Targets: 8 to 12 turns per fight; boss win rate at least 85 of 100 at area 1
easing to about 60 at area 9 (starter-quality builds, measured with the balance tool: report the
numbers). This DELIBERATELY changes the shipped ladders, so regenerate
`tests/fixtures/chimera_scrapyard_ladder_baseline.json` from the new data in the SAME commit and say so in
the commit body; keep the strictness (exact equality) and the strengths-never-fall check; the old three
ladders' ids stay as aliases so older saves resolve (see rule below). Keep rungs of area 1 gentle for a
six-year-old. Within the caps; no new battle rule.

**13. `rq-13-frames-workshop`: frames, workshop and spare frame (owner approved).** The FIRST frame is given;
the SECOND is BUILT from stored parts and unlocks after the first area is cleared or after the first
defeat. The workshop stores 12 parts, plus 2 per area cleared. A spare frame can be swapped in once per
area, between fights only. Any part on any frame (no frame-locked parts). Data first; frames differ by
core, bag size and one rule-light perk (see slice 7's design doc when it exists; if it does not, keep the
frame data minimal and say so). Additive calls: `frames_get`, `workshop_get`, `workshop_store`,
`frame_swap` with refusals as `invalid` events. Tests: unlock paths, capacity growth, swap once per area,
refusals, determinism.

**Save rule for slices 9 to 13:** saves hold part and area IDS, not stats; a renamed part gets an alias
entry so old saves resolve; unknown ids are kept aside (never dropped) and never crash a load.

## 2. What NOT to do

No story, no flashbacks, no handler lines, nothing from the private story doc. No screens, hosts,
TypeScript or art change. No second save path. No cap change. No whole-suite run.

## 3. Verification and reporting

After each slice: the targeted tests in rule 5, then mail the head. Final line of every report: head
sha, files, test counts, balance key lines, reused list, anything not met.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Blocked |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-scrapyard-rules-queue-directive |
| Base branch | integration/scrapyard-demo |
| Base commit | a509c0480b65fd39249b4b7d24c0846a9d1d0b61 |

**Status log**
- 2026-11-29 21:50 · devin-overseer (delegated) · none → Queued — devin-overseer: landed from docs/scrapyard-rules-queue (cherry-pick 6a439724); Robert-approved via #822388/#822552; HOLD at Queued until hometower mails 'integration has 4b', then approve with base_branch=integration/scrapyard-demo; under delegate.envelope
- 2026-11-29 21:57 · devin-overseer (delegated) · Queued → Approved — lint override: dispatch-path-missing findings are false positives: directive's declared base is integration/scrapyard-demo, where every cited path exists (verified on origin/integration/scrapyard-demo @a509c048); docs/AFFECTED_TESTS.md is cited conditionally ('if present') and lands with the tools/affected-tests merge. 4b prerequisite confirmed landed per hometower #822630.; under delegate.band-normal, delegate.self-drafted, delegate.rate-limit
- 2026-11-29 21:57 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-rules-queue-directive; base origin/integration/scrapyard-demo (local integration/scrapyard-demo differs); lane=default; model=swe-2-high; perm=accept-edits; persona=steady-builder; agent_id=01M8N664W925C2S3VHQKW2MJCM
- 2026-11-29 22:09 · dispatcher · launched pid=24376; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-rules-queue-directive; copied ts/src/games/game-metadata.json; provisioned: uv sync --frozen; permission-mode=accept-edits (no `## Sandbox needs` — default deny)
- 2026-11-29 23:18 · devin · In progress → Review — rq-1-lr-limbs done. head 8b042079c5d3dbb513c4c871aec6a98d1c9f71b7, pushed on directive/rfdgamestudio-scrapyard-rules-queue-directive (pre-push hook green: py non-slow suite + 2987 vitest). Remote verified: origin/branch=8b042079 vs origin/integration/scrapyard-demo=a509c048, exactly 1 commit ahead. Refused commands reported per persona: `git push origin HEAD:directive/scrapyard-rq-1-lr-limbs` (slice ref exists locally at same sha; overseer may create remote ref or fast-forward), `uv run python scripts/scrapyard_content.py --check` (covered by parts-test subprocess check, passed), mailbox_send (report carried here). Files: games/chimera_scrapyard/{data.yaml,content.lua,logic.lua,zones.lua}, tests/test_chimera_scrapyard.py, tests/test_chimera_scrapyard_lr_limbs.py (new, 14 tests). Tests: targeted pytest 262 passed 0 failed; ts vitest determinism + data_schemas 14/14; test_scrapyard_balance.py started once in background per rule 5, result pending. Reused: usable_now gating, invalid-event refusal shape, zones-test runtime helper, bag/salvage plumbing. Caps untouched; additive API (equip optional slot arg). review: branch already merged at 8b042079c5d3dbb513c4c871aec6a98d1c9f71b7 spent: devin 69 min est. n/a
- 2026-11-29 23:19 · devin-overseer (delegated) · Review → Blocked — slice boundary transit: rq-1-lr-limbs delivered @8b042079 and integrated to integration/scrapyard-demo by hometower (#822714 APPROVE); cycling row for slice 2 rq-2-basic-attacks per run order; under delegate.envelope
- 2026-11-29 23:20 · devin-overseer (delegated) · Blocked → Queued — requeue for slice 2 rq-2-basic-attacks: slice 1 integrated @8b042079 (hometower #822714); agent must use `slots` field not a new one; base integration/scrapyard-demo now @8b042079; run order 1,2,3,10,11,[12 hold],13,4-9; under delegate.requeue
- 2026-11-29 23:20 · devin-overseer (delegated) · Queued → Approved — lint override: dispatch-path-missing findings are false positives for a base-branched directive: declared base integration/scrapyard-demo @8b042079 carries every cited path (verified on origin); design docs live on docs/scrapyard-title landing on the base per laptop/hometower plan; docs/AFFECTED_TESTS.md cited conditionally. Slice 1 integrated; requeue for slice 2 per hometower #822714.; under delegate.band-normal, delegate.self-drafted, delegate.rate-limit
- 2026-11-29 23:21 · dispatcher · Approved → Blocked — stale check failed: rev-list origin/directive/rfdgamestudio-scrapyard-rules-queue-directive..integration/scrapyard-demo: fatal: ambiguous argument 'origin/directive/rfdgamestudio-scrapyard-rules-queue-directive..integration/scrapyard-demo': unknown revision or path not in the working tree. Use '--'
<!-- queue:end -->
