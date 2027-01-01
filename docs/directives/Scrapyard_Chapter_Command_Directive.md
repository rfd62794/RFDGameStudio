# Scrapyard chapter command: one command that checks, renumbers, draws and previews (Size S)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Draft |
| Assigned to | devin |
| Branch | - |
| Base branch | - |
| Depends on | Scrapyard_Chapter_File_Directive.md, Studio_Scene_Kit_Speed_Tools_Directive.md |

**Status log**
- 2026-12-09 · claude-laptop · none → Draft — owner approved the plan 2026-12-09 (step 2, content tool, slice 2 of 2)
<!-- queue:end -->

**Read first:** `AGENTS.md`, `scripts/scrapyard_story_path.py`, `hosts/miyoo/scripts/story_art.py`, and the
scene kit's README (in the scenekit folder under tools).

## Why this exists

Owner, 2026-12-09: the content tool is one command that checks, draws, renumbers and previews a chapter. Today
that is three separate steps by hand: `scripts/scrapyard_story_path.py` (renumber), `story_art.py --sheet`
(draw and preview, which deletes and redraws every `sprites/story_NN`), then editing the picture checksums in
`hosts/miyoo/sprites/approved.json`. Adding one page renumbers every later picture, so a hand edit is easy to get
wrong. The next step of the plan (one new scene and fight, timed) measures this command.

**Order:** needs the chapter file `games/chimera_scrapyard/chapters/yard.yaml` (slice 1 creates it) and `scenekit check` (scene kit part 2).
If either is absent, STOP and write Blocked with which one.

## Scope

New files to create: `scripts/scrapyard_chapter.py` and `tests/test_scrapyard_chapter.py`. One short section in the scene kit's README. Nothing else.

## The work

`scripts/scrapyard_chapter.py CHAPTER [--check-only] [--sheet DIR] [--approve]`, calling the existing code, not
copying it. In this order, stopping at the first failure with a non-zero exit and a message naming the problem:

1. **Check:** the generator's checks (foes, parts) and `scenekit check`. Text limits are those of the game's
   `dialogue.yaml`: at most 3 lines, at most 36 characters a line. The approved script has a 33 character line;
   if `scenekit check` has a lower limit, pass the limit in or report it. Never change words to fit.
2. **Renumber:** write `games/chimera_scrapyard/story_path.lua`.
3. **Draw:** run `story_art.py` (needs pillow; without it, say the exact command
   `uv run --with pillow==11.3.0 python scripts/scrapyard_chapter.py ...` and exit non-zero).
4. **Preview:** contact sheets into `--sheet DIR` (default `.devin-scratch/chapter-preview`), and print which
   `story_NN` pictures are new, changed or removed compared with `approved.json`.

`--check-only` stops after step 1 and writes nothing. `--approve` is a separate, later run after a person or
reviewer has looked at the sheets: it writes the `story_NN` checksums into `approved.json`, removes entries for
removed pictures, and touches no other entry. Without `--approve`, `approved.json` is never written.

The draw step is a function the tests can replace, so the tests need no pillow.

## What NOT to do

- No new or changed story words, and no picture or `approved.json` change in this run.
- No change to `story_art.py`'s drawing, to `hosts/core`, to rules or to the screen.
- No new dependency in `pyproject.toml` or `uv.lock`. No device access, sync or install. No audio.

## Verification

```
uv run pytest -q tests/test_scrapyard_chapter.py
uv run pytest -q tests/test_miyoo_scrapyard_story.py
uv run python scripts/scrapyard_chapter.py games/chimera_scrapyard/chapters/yard.yaml --check-only
git status --porcelain -- games hosts
```

Expected: 0 failed, no skips; the check exits 0; the last prints nothing. Tests use a copy of the chapter in a
temporary folder and cover: a bad foe id, a bad part, an over-long line, `--check-only` writing nothing, added and
removed pages reported, `--approve` changing only `story_NN` entries.

## Rules for this run

- Non-interactive: no install, download or fetch; read nothing outside the worktree; do not hunt for something
  missing. If a tool call is blocked, stop and write why in the Status row.
- Commit only on your directive branch. No push to main, no merge, no deploy, no history rewrite.
- No scratch files outside `.devin-scratch/`. Public repository: no secrets, private names or machine paths.
- Status row: Review only when every completion box is met.

## Completion criteria

- [ ] One command checks, renumbers, draws and previews; documented in the README <!-- test: tests/test_scrapyard_chapter.py -->
- [ ] `approved.json` is written only with `--approve` <!-- test: tests/test_scrapyard_chapter.py -->
- [ ] Verification commands end with 0 failed

## Report

Head sha, test tail, the `--check-only` output, and the command the controller runs to draw for real.

## Sandbox needs

- Exec(uv run pytest)
- Exec(uv run python scripts/scrapyard_chapter.py)
- Exec(git status)
- Exec(git diff)
- Exec(git log)
- Exec(git add)
- Exec(git commit)
