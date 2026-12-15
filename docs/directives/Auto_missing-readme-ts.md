# ts has no README while its peers do

## 1. Why this exists

This directive was generated from a workspace scan, not written by hand. It matched the
`missing-readme` category in the install's `backlog_policy.yaml`, which Robert authorised for
automatic dispatch:

> A package with no README. Additive, one file, and the agent has to read the code to write it - which surfaces problems as a side effect.

Nobody looked at this specific case before it was dispatched. Treat the finding as a
claim to verify, not as an instruction - §5 says what to do if it is wrong.

## 2. Scope

```
ts/README.md
```

At most 1 file(s). A change that needs more than that is a
different task: stop and report it rather than widening this one.

## 3. The work

`ts/README.md` has no README while its sibling packages do. Write one.

Read the package's code first - the README must describe what is actually there. Cover:
what this package is for, how it is used (a real call, taken from the code or its
tests), and what it depends on. Match the length and tone of a sibling package's README.

Do not describe intentions, roadmaps, or anything you cannot see in the code.

## Verification

Run `git diff --stat`; it must pass (the check command for this directive).

## Rules for this run

- **Write only inside this worktree.** Never `%TEMP%`, never `/tmp`. Scratch goes in `.devin-scratch/`.
- **Do not delete anything.** `rm` is not permitted in a headless run and ends it silently.
- **One shell command at a time.** No `&&` or `;` chains, no `$(...)`, no heredocs, no `cat`
  piped into a command. Each of these ended a real run without a word.
- Commit with a plain single-line message: `git commit -m "one line"`.
- Use the `python` already on PATH. Do not probe for interpreters or create a venv.
- No servers and no long-running processes.
- Never merge, rebase onto, or push to the default branch.
- **If a command is refused, stop immediately** and report Blocked naming the refused
  command. Working around a refusal is what killed every run that died silently; the
  refusal itself is useful information and reporting it is a successful outcome.
- **If the task turns out to be wrong, stop and say so.** This directive was generated
  automatically from a scan, and a scan can be wrong. Reporting "this was a false
  positive, here is why" is a complete and welcome result - do not invent work to do.
- **This change is purely additive.** Create the new file and change nothing else. If
  making it pass would require editing existing code, stop and report that instead -
  that is a finding worth more than the file.

## 5. If the finding is wrong

The scan that produced this can be wrong: a module may be tested somewhere the scan did
not look, a README may live one level up, a marker may already be resolved. If so, stop,
report Blocked, and state what the scan missed. That report is how the finder gets
fixed, and it is worth more than the work would have been.

## 6. Completion criteria

- [ ] `git diff --stat` passes.
- [ ] Nothing outside §2 was modified.
- [ ] Nothing was deleted.
- [ ] If anything was refused or the finding was wrong, it is reported rather than worked around.

## 7. Report

What you changed and why. The real output of the check command, pasted. Anything about
the finding that was inaccurate. And any refused command, verbatim.

<!-- check: git diff --stat -->

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Review |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-auto-missing-readme-ts |
| Base branch | - |
| Base commit | 8d0a1943f6e2c1bd1c8854555f548e5009d6e8b6 |
| Head commit | 509a4d51db743247b5aa3dc4bace662017d1fa05 |
| Head remote | rfd62794/rfdgamestudio |
| Policy | missing-readme |

**Status log**
- 2026-10-22 15:30 · backlog-policy · none → Queued — generated from a missing-readme finding authorised in backlog_policy.yaml
- 2026-11-28 20:35 · robert-claude-laptop · Queued → Approved — lint override: False positive: dispatch-path-missing cites ts/README.md, the file this directive creates (triage 2026-11-28; Robert approved Local Devin use 2026-11-28). Review must confirm the file exists.
- 2026-11-28 20:35 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-auto-missing-readme-ts; lane=default; model=swe-2-high; perm=accept-edits; persona=steady-builder; agent_id=01M8JF3FGG1V2GRN8VAQCKBBMA
- 2026-11-28 20:46 · dispatcher · launched pid=23028; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-auto-missing-readme-ts; copied ts/src/games/game-metadata.json; provisioned: uv sync --frozen; permission-mode=accept-edits (no `## Sandbox needs` — default deny)
- 2026-11-28 20:59 · devin-overseer (delegated) · In progress → Review — Created ts/README.md (82 lines) describing the TS-native runtime + arcade, matched to packages/itch_publisher/README.md tone. Real usage taken from src/engine/runtime.ts (loadGame/call/getSchema) and src/games/shoal/config.ts. Check: git diff --stat -> 'ts/README.md | 82 ++++ 1 file changed, 82 insertions(+)'. Finding verified accurate: no ts/README* existed. Pre-push hook green: 311 test files / 2980 tests passed + 16 build tests, typecheck clean. Pushed as 23d17ad2.; under delegate.envelope [origin] spent: devin 6 min est. n/a
- 2026-12-06 19:36 · agentflow-tick · Review → Blocked — review NEEDS_CHANGES - ts/README.md:30 The README claims both game YAML and Lua are bundled by import.meta.glob. In reality YAML is manually statically imported and registered in GAME_ASSETS, while only Lua uses import.meta.glob; a contributor following the README would misunderstand how adding a Lua-backed game works.
- 2026-12-06 19:37 · agentflow-tick · Blocked → Queued — auto-retry 1/1: review NEEDS_CHANGES - ts/README.md:30 The README claims both game YAML and Lua are bundled by import.meta.glob. In reality YAML is manually statically imported and registered in GAME_ASSETS, while only Lua uses import.meta.glob; a contributor following the README would misunderstand how adding a Lua-backed game works.
- 2026-12-06 19:38 · agentflow-tick · Queued → Approved — auto-retry 1/1: review NEEDS_CHANGES - ts/README.md:30 The README claims both game YAML and Lua are bundled by import.meta.glob. In reality YAML is manually statically imported and registered in GAME_ASSETS, while only Lua uses import.meta.glob; a contributor following the README would misunderstand how adding a Lua-backed game works.
- 2026-12-06 21:58 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-auto-missing-readme-ts; lane=default; model=swe-2-1-high; perm=accept-edits; persona=steady-builder; agent_id=01M97719W469D615N1GREDJ4BD
- 2026-12-06 21:59 · dispatcher · In progress → Approved — dispatch rolled back: flow hard-stopped (stage provision)
- 2026-12-07 07:23 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-auto-missing-readme-ts; lane=default; model=swe-2-1-high; perm=accept-edits; persona=steady-builder; agent_id=01M987AQTMCRNMHGHNE4XW3MEC
- 2026-12-07 07:24 · dispatcher · launched pid=5880; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-auto-missing-readme-ts; resynced: merged main into directive/rfdgamestudio-auto-missing-readme-ts (541 commit(s), clean); provisioned: uv sync --frozen; permission-mode=accept-edits (no `## Sandbox needs` — default deny)
- 2026-12-08 18:53 · agentflow-tick · In progress → Blocked — host shutdown/reboot; last activity 2026-12-07T07:47:14, found gone at 2026-12-08T18:36:15 (boot 2026-12-08T18:34:54, trigger lock-takeover); wip committed af4ab7b, NOT pushed:
- 2026-12-09 21:28 · devin-laptop-overseer (delegated) · Blocked → Queued — requeue per standing drain rule: dead launch/stale branch/false-stale; recommendation=requeue; under delegate.requeue
- 2026-12-09 21:36 · devin-laptop-overseer (delegated) · Queued → Approved — lint override: create-file directive: ts/README.md absence at main IS the finding; cited path is the deliverable; under delegate.band-low, delegate.rate-limit
- 2026-12-12 21:05 · dispatcher · Approved → In progress — dispatched devin on hometower in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-auto-missing-readme-ts; lane=default; model=swe-2-1-high; perm=accept-edits; persona=steady-builder; agent_id=01M9PJANM850SNC3E73VEW2JHY
- 2026-12-12 21:06 · dispatcher · launched pid=9764; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-auto-missing-readme-ts; copied ts/src/games/game-metadata.json; resynced: merged main into directive/rfdgamestudio-auto-missing-readme-ts (595 commit(s), clean); provisioned: uv sync --frozen; permission-mode=accept-edits (no `## Sandbox needs` — default deny)
- 2026-12-12 21:18 · devin (delegated) · In progress → Review — Corrected ts/README.md Lua loading facts and hybrid-game guidance; verification: git diff --stat -> 'ts/README.md | 42 +++++++++++++++++++++++++++--------------- 1 file changed, 27 insertions(+), 15 deletions(-)'; committed 509a4d51 and pushed.; under delegate.envelope [origin] spent: devin 0 min est. n/a
<!-- queue:end -->
