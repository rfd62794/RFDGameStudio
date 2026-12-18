# Scrapyard Parts Gallery: look at every part from the title

## Why this exists

The game's main player is six and asked for a way to look at all the parts. The owner approved a parts
gallery. All 30 parts have their own pictures under `hosts/miyoo/sprites/`, and the part data is the
`parts` list in `games/chimera_scrapyard/content.lua` (global `SCRAPYARD_CONTENT`). Today the title
menu in `hosts/miyoo/screens/chimera_scrapyard.lua` is `TITLE_MENU = { "Play", "How to play" }` and
there is no way to see a part outside a fight.

## Scope

1. `hosts/miyoo/screens/chimera_scrapyard.lua`: a third title entry and a gallery mode.
2. `tests/test_miyoo_scrapyard_screen.py`: tests for it.

## The work

- Title menu becomes `Play`, `How to play`, `Parts`. `Parts` goes LAST so existing presses still work.
- Choosing it opens the gallery: one part per page. The figure shows ONLY that part's picture, with the
  part's name. The words on screen say its kind (Head, Chest, Left arm, ...), its family or brand if
  it has one, and its numbers in easy words, reusing the wording the screen already uses for parts.
- Order: grouped by family or brand, and inside a group by slot in the rules' slot order. The order is
  the same every time.
- Left/Right turn one page and wrap at both ends. Up/Down jump to the previous or next group and wrap.
  The footer says so in a few short words. A position such as `3/30` is shown.
- B (`cancel`) returns to the title with the cursor on `Parts`. A (`confirm`) turns one page forward.
- Looking at the gallery changes nothing about a run, the ladders cleared or the random choices.
- Every line fits the screen as the existing screen tests require. Words a young child can read.
- The list comes from the content data. Do not copy part names, ids or numbers into the screen.

## What NOT to do

- Do not edit anything under `hosts/core/`, `games/`, `engine/`, `ts/` or any `.rs` file. Another run
  is changing `hosts/core` at the same time.
- Do not edit or regenerate golden images under `hosts/miyoo/tests/`. The title frames will differ
  because of the new entry; the controller redraws them. List any golden step that fails.
- No saving, no collecting or swapping, no new art, no franchise names.
- Do not change existing tests except where they list the title menu entries; say which you changed.

## Verification

Run from the repository root. Baseline on this branch's parent, 2026-11-29: `77 passed`.

```
uv run pytest -q tests/test_miyoo_scrapyard_screen.py
git status --short
```

Expected: 0 failed, no new skips, more tests than the baseline; only the two files in Scope changed.

## Sandbox needs

- Exec(uv run pytest)
- Exec(git status)

## Rules for this run

- NON-INTERACTIVE: any command that needs confirmation ends the run. Never install, download or
  fetch anything. Never read outside the working directory.
- Create no scratch or debug files; if one is unavoidable it goes in `.devin-scratch/` and stays.
- Never commit to main, never push by hand, never deploy. Work stays on the `directive/<slug>` branch.
- If a command is blocked, stop and write why in the Status row.

## Completion criteria

- [ ] `Parts` on the title opens a gallery that shows every part in the content data once.
- [ ] Paging, group jumps and back work and are tested; a run is unaffected.
- [ ] The verification commands show the expected results.
- [ ] Work committed on the directive branch.

## Report

Head sha, test result lines, files changed, failing golden steps if known, and anything not done.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Superseded |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-scrapyard-parts-gallery-directive |
| Base branch | docs/scrapyard-gallery |
| Base commit | bf55a4c5c36acbe49f4968f1cfc9cef28b11ede3 |
| Head commit | 6458bfeeecc8a857e2845ac78649103148f9778d |
| Head remote | rfd62794/rfdgamestudio |

**Status log**
- 2026-11-29 21:28 · robert-claude-laptop · none → Queued
- 2026-11-29 21:28 · robert-claude-laptop · Queued → Approved — lint override: tests/test_miyoo_scrapyard_screen.py exists on the base branch docs/scrapyard-gallery (checked with git cat-file); it is not on main yet
- 2026-11-29 21:29 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-parts-gallery-directive; lane=default; model=swe-2-high; perm=smart; persona=steady-builder; agent_id=01M8N4HQEG8HEBR0HA27YW1WHN
- 2026-11-29 21:36 · dispatcher · launched pid=27640; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-parts-gallery-directive; copied ts/src/games/game-metadata.json; provisioned: uv sync --frozen; permission-mode=smart (`## Sandbox needs` declared (2 declared need(s), repo-scoped only))
- 2026-11-29 22:33 · devin · In progress → Review — Done. Title menu is now Play / How to play / Parts (Parts last; existing presses unchanged). New `gallery` mode in hosts/miyoo/screens/chimera_scrapyard.lua: one part per page, list built from data.parts grouped by family (pool order: Scrap, Trueflame, Icevault, Quicksilver) with parts inside a family in the rules' slot order — deterministic, consumes no RNG. Page shows only that part's picture + name (single-part figure), title carries family+kind words ("Scrap HEAD"), status carries "Tough N i/30", action boxes carry Health/Power and Fast/Aim numbers in easy words, footer explains L/R = page, U/D = family, B = back. L/R and A turn pages with wrap; U/D jump families with wrap; B returns to title with cursor on Parts. Tests: updated the one existing title-menu assertion (test_the_game_starts_on_a_title_with_play_highlighted) and added 5 gallery tests (entry/order/words, wrap + family jumps, A/B behaviour, run unaffected). Verification: `uv run pytest -q tests/test_miyoo_scrapyard_screen.py` -> 83 passed, 0 failed (was 77 on parent; +6 new), git status shows only the two in-scope files. Golden frames: expected NO diffs — the title frame draws only the two buttons around focus (Play/How to play), and the golden scenario never selects Parts, so all recorded steps render identically; not re-recorded per scope. [origin] spent: devin 56 min est. n/a
- 2026-12-02 12:56 · robert-claude-laptop · Review → Superseded — superseded_by: commit:6458bfee - note: branch head 6458bfee is an ancestor of main (independent review 12-02); work already landed
<!-- queue:end -->
