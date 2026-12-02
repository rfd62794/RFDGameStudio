# Studio music: sound effects as data (Size M)

**Status: approved by the owner (Robert, 2026-11-29 overnight, verbatim: "I want Sound and
Music converted to YAML/Data Files as well, to make everything reusable and easy-to-edit" —
relayed by claude-laptop mail #822733).**
Builder: **Devin**. One run, one branch. Does NOT touch `hosts/` or any Scrapyard screen —
laptop owns that chain overnight (#822727).

**Base:** `feat/studio-music` at `297a11ea` (the reusable music system; it may merge to main
while you work — do NOT rebase onto main, stay on the music branch base).
**Branch:** `directive/studio-music-sfx-yaml`. Push `git push origin HEAD:directive/studio-music-sfx-yaml`.

**Read first:** `AGENTS.md`, `studio/music/README.md`, `studio/music/synth.py`,
`studio/music/__main__.py`, `studio/music/songs/*.yaml`, `tests/test_studio_music.py`,
`ts/src/engine/shared/sfx/types.ts`, `ts/src/engine/shared/sfx/events.ts`,
`ts/src/engine/shared/sfx/engine.ts`, `ts/src/engine/shared/sfx/index.ts`, and every
`ts/src/games/*/utils/sound*.ts` / `dissonance/utils/playSfx.ts` that registers custom events
(`grep -rn "sfx.register\|playSfx\|soundEffects" ts/src/games/`). `docs/AFFECTED_TESTS.md` if present.

## 1. What to build

### Part 1 — sound effects as YAML inside `studio/music`

Extend the music package so a sound effect is data, not code:

- A YAML schema for SFX events mirroring `ts/src/engine/shared/sfx/types.ts` exactly:
  an event is an ordered list of notes; a note is a tone (`type` oscillator, `from` Hz,
  optional `to` Hz sweep, `at` delay s, `dur` s, `vol` 0..1, optional `attack` s) or a
  noise burst (`kind: noise`, `at`, `dur`, `vol`, `attack`, optional `filterType`,
  `filterFreq`, `filterQ`). Same field names, same optionality — the YAML must round-trip
  to the TS shapes without translation loss.
- A renderer reusing `synth.py`'s DSP path to write a WAV per event (or per file of events —
  pick the shape that keeps `__main__.py` simple and document it in the README).
- Deterministic: identical YAML → byte-identical WAV.
- Tests: schema parse, WAV header/format validity, determinism, one tone and one noise
  event rendering non-silence.

### Part 2 — web SFX tables move to YAML with a generated TS file

- Move the built-in registry in `ts/src/engine/shared/sfx/events.ts` and every per-game
  custom event definition that uses the shared engine into YAML data files (suggested home:
  `studio/music/sfx/` for shared events and a per-game or shared `sfx/` area for game ones —
  keep it boring and consistent).
- Generate a TypeScript file from that YAML (checked into the repo, e.g. a `generated.ts`
  next to `events.ts` or a small `ts/src/engine/shared/sfx/data/` module). `events.ts`
  re-exports/wraps the generated data so `sfx.play('hit')` and every existing call site
  keep working unchanged — additive API, no signature changes.
- A test asserting the generated values equal today's literals (the pre-move event defs).
  **No change to how anything sounds** — this is a pure data move; if a value would change,
  STOP and report it instead of "fixing" it.
- The generator itself is a small script (Python next to `studio/music`, or the repo's
  existing codegen convention if one exists — check first) plus its own test that regeneration
  is a no-op on the committed output.

### Part 3 — Scrapyard starter YAML

Starter SFX YAML for Chimera Scrapyard using the Part 1 format: `select`, `back`, `hit`,
`break`, `win`, `lose`. Plain cartoon-silly sounds (short, bright, forgiving — match the
tone of the existing `CLICK`/`HIT`/`WIN`/`LOSE` events, tuned for a kid-facing handheld).
These are data only — no wiring into the game (the screen chain is frozen tonight).

## 2. Rules that hold

1. **Data first.** All numbers live in YAML; generated/compiled artifacts are regenerated,
   never hand-edited. `--check`-style drift guards wherever the repo already has that pattern.
2. **No sound changes.** Part 2 is a move, not a remix. Parts 1 and 3 add new data only.
3. **Never touch:** `hosts/`, any Scrapyard screen/UI, `engine/` battle logic, Dissonance
   behavior, `ts/tools/miyoo-art`, anything that changes runtime audio output.
4. **Tests are targeted, never the whole suite** (owner rule: heavy jobs off this laptop
   until 06:00): run `tests/test_studio_music.py` + the new tests, the sfx-related vitest
   files you touched, and the equality/drift tests. The pre-push hook does the rest.
   0 failed, nothing newly skipped.
5. **Kid-friendly:** names plain and cartoon-silly; no franchise names.
6. **Non-interactive run:** a tool call that needs confirmation ends the run. No install,
   download or fetch. Read nothing outside the worktree. Commit only on the slice branch;
   no merge, no deploy, no history rewrite.

## 3. Verification and reporting

Final line of every report: head sha, files, test counts (pytest + vitest separately),
whether generated-TS equality test passes, anything not met.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Review |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-studio-music-sfx-yaml-directive |
| Base branch | feat/studio-music |
| Base commit | 297a11eabd1b5566b04654b45a60ebb1b7ba2420 |
| Head commit | 82127777cc2654b257b78e72c05871fac7a54c17 |
| Head remote | rfd62794/rfdgamestudio |

**Status log**
- 2026-11-29 23:34 · devin-overseer (delegated) · none → Queued — new directive landed on main 3579d24d; owner-approved via laptop mail #822733 (Robert verbatim sfx/music->YAML); base feat/studio-music@297a11ea per laptop; hosts/+Scrapyard screen frozen tonight (#822727) - directive forbids both; under delegate.envelope
- 2026-11-29 23:35 · devin-overseer (delegated) · Queued → Approved — lint override: dispatch-path-missing expected: declared base feat/studio-music@297a11ea carries studio/music/* and ts/src/engine/shared/sfx/*; neither exists on main yet (music PR #308 pending merge). Same false-positive class as the rules-queue directive.; under delegate.band-normal, delegate.self-drafted, delegate.rate-limit
- 2026-11-29 23:35 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-studio-music-sfx-yaml-directive; lane=default; model=swe-2-high; perm=accept-edits; persona=steady-builder; agent_id=01M8NBSE8PAV57EN49YCYD7NPT
- 2026-11-29 23:44 · dispatcher · launched pid=14604; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-studio-music-sfx-yaml-directive; copied ts/src/games/game-metadata.json; provisioned: uv sync --frozen; permission-mode=accept-edits (no `## Sandbox needs` — default deny)
- 2026-11-30 00:12 · devin · In progress → Review — Done. head 82127777cc26 on directive/rfdgamestudio-studio-music-sfx-yaml-directive (base feat/studio-music@297a11ea, not rebased). 16 files: studio/music/sfx.py (schema mirroring types.ts + deterministic WAV renderer + python -m studio.music.sfx CLI, one wav per event), studio/music/sfx_ts.py (yaml->ts generator + --check), studio/music/sfx/{shared,slither_rogue,scrapcrawl,chimera_wilds,chimera_scrapyard}.yaml, ts/src/engine/shared/sfx/events.generated.ts (regenerated, committed), events.ts re-exports it, index.ts re-exports the module, 3 game sound.ts register from generated tables, tests/test_studio_music_sfx.py + ts/tests/test_sfx_yaml_data.ts, README updated. Generated-TS equality test PASSES (toEqual vs pre-move literals for all 4 wired namespaces; codegen no-op test passes). Targeted runs: pytest test_studio_music.py+test_studio_music_sfx.py 31/31; vitest sfx files 46/46; npx tsc clean. Pre-push hook ran FULL suite: pytest 1222 passed/12 skipped/38 deselected, vitest 2994 passed/30 skipped, build test 16/16. No sound changes; hosts/, Scrapyard screens, engine battle logic, dissonance behavior untouched. Not met: nothing. [origin] spent: devin 28 min est. n/a
<!-- queue:end -->
