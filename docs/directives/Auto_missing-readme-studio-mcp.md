# studio_mcp has no README while its peers do

## 1. Why this exists

This directive was generated from a workspace scan, not written by hand. It matched the
`missing-readme` category in the install's `backlog_policy.yaml`, which Robert authorised for
automatic dispatch:

> A package with no README. Additive, one file, and the agent has to read the code to write it - which surfaces problems as a side effect.

Nobody looked at this specific case before it was dispatched. Treat the finding as a
claim to verify, not as an instruction - §5 says what to do if it is wrong.

## 2. Scope

```
studio_mcp/README.md
```

At most 1 file(s). A change that needs more than that is a
different task: stop and report it rather than widening this one.

## 3. The work

`studio_mcp/README.md` has no README while its sibling packages do. Write one.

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
| Branch | directive/rfdgamestudio-auto-missing-readme-studio-mcp |
| Base branch | - |
| Base commit | 69bc0952e94c428e64206feb4e917791e73f6eeb |
| Head commit | d25a1b5f9fcbb35bad0d5c4d9049a996f82cd05d |
| Head remote | rfd62794/rfdgamestudio |
| Policy | missing-readme |

**Status log**
- 2026-10-22 14:21 · backlog-policy · none → Queued — generated from a missing-readme finding authorised in backlog_policy.yaml
- 2026-11-28 19:03 · robert-claude-laptop · Queued → Approved — lint override: False positive: dispatch-path-missing cites studio_mcp/README.md, which is the file this directive creates (triage 2026-11-28; Robert asked to dispatch pending work). Review must confirm the file exists.
- 2026-11-28 19:07 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-auto-missing-readme-studio-mcp; lane=default; model=swe-2-high; perm=accept-edits; persona=steady-builder; agent_id=01M8JA1F5HGS8DKNRJPPBSE0SX
- 2026-11-28 19:16 · dispatcher · launched pid=18436; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-auto-missing-readme-studio-mcp; copied ts/src/games/game-metadata.json; provisioned: uv sync --frozen; permission-mode=accept-edits (no `## Sandbox needs` — default deny)
- 2026-11-28 19:29 · devin · In progress → Review — Created studio_mcp/README.md (87 lines) describing the RFDStudioMCP FastMCP SSE server (port 8025), its 17 registered tools, modules/subpackages, dependencies, and tests. Verified with git diff --stat; pushed with all pre-push checks passing (pytest + vitest, 729s). Note: sibling studio/ also lacks a README — out of scope for this directive. [origin] spent: devin 13 min est. n/a
- 2026-12-06 19:22 · agentflow-tick · Review → Blocked — review NEEDS_CHANGES - studio_mcp/README.md:11 A reader follows the first documented run command. `pyproject.toml` points `studio-mcp` at `studio_mcp.server:asgi_app`, but that object is a Starlette ASGI app instance rather than a zero-argument CLI entry function, so invoking the console script cannot start the server.; studio_mcp/README.md:21 A client relies on the stated universal error contract. Registered tools contain uncaught filesystem, validation, and runtime failure paths, so failures are not guaranteed to return the documented `{'error': str, 'tool': str}` dict shape.
- 2026-12-06 19:22 · agentflow-tick · Blocked → Queued — auto-retry 1/1: review NEEDS_CHANGES - studio_mcp/README.md:11 A reader follows the first documented run command. `pyproject.toml` points `studio-mcp` at `studio_mcp.server:asgi_app`, but that object is a Starlette ASGI app instance rather than a zero-argument CLI entry function, so invoking the console script cannot start the server.; studio_mcp/README.md:21 A client relies on the stated universal error contract. Registered tools contain uncaught filesystem, validation, and runtime failure paths, so failures are not guaranteed to return the documented `{'error': str, 'tool': str}` dict shape.
- 2026-12-06 19:23 · agentflow-tick · Queued → Approved — auto-retry 1/1: review NEEDS_CHANGES - studio_mcp/README.md:11 A reader follows the first documented run command. `pyproject.toml` points `studio-mcp` at `studio_mcp.server:asgi_app`, but that object is a Starlette ASGI app instance rather than a zero-argument CLI entry function, so invoking the console script cannot start the server.; studio_mcp/README.md:21 A client relies on the stated universal error contract. Registered tools contain uncaught filesystem, validation, and runtime failure paths, so failures are not guaranteed to return the documented `{'error': str, 'tool': str}` dict shape.
- 2026-12-07 07:25 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-auto-missing-readme-studio-mcp; lane=default; model=swe-2-1-high; perm=accept-edits; persona=steady-builder; agent_id=01M987E0R39XVJBXRBJ3F9S5XS
- 2026-12-07 07:26 · dispatcher · launched pid=15508; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-auto-missing-readme-studio-mcp; copied ts/src/games/game-metadata.json; resynced: merged main into directive/rfdgamestudio-auto-missing-readme-studio-mcp (546 commit(s), clean); provisioned: uv sync --frozen; permission-mode=accept-edits (no `## Sandbox needs` — default deny)
- 2026-12-08 18:57 · agentflow-tick · In progress → Blocked — host shutdown/reboot; last activity 2026-12-07T07:47:23, found gone at 2026-12-08T18:36:15 (boot 2026-12-08T18:34:54, trigger lock-takeover); wip committed 48e3643, NOT pushed:
- 2026-12-09 21:29 · devin-laptop-overseer (delegated) · Blocked → Queued — requeue per standing drain rule: dead launch/stale branch/false-stale; recommendation=requeue; under delegate.requeue
- 2026-12-09 21:37 · devin-laptop-overseer (delegated) · Queued → Approved — lint override: create-file directive: studio_mcp/README.md absence at main IS the finding; cited path is the deliverable; under delegate.band-low, delegate.rate-limit
- 2026-12-11 05:38 · dispatcher · Approved → In progress — dispatched devin on hometower in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-auto-missing-readme-studio-mcp; lane=default; model=swe-2-1-high; perm=accept-edits; persona=steady-builder; agent_id=01M9JAXF0302RWCYX5JJXZGNAA
- 2026-12-11 05:39 · dispatcher · launched pid=3252; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-auto-missing-readme-studio-mcp; copied ts/src/games/game-metadata.json; resynced: merged main into directive/rfdgamestudio-auto-missing-readme-studio-mcp (596 commit(s), clean); provisioned: uv sync --frozen; permission-mode=accept-edits (no `## Sandbox needs` — default deny)
- 2026-12-11 05:57 · devin (delegated) · In progress → Review — under delegate.envelope [origin] spent: devin 0 min est. n/a
<!-- queue:end -->
