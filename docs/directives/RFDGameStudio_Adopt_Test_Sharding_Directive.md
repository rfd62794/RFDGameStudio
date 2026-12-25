# RFDGameStudio: adopt test sharding - shard the full suite, gate on the merged record

Size: M. Repo: RFDGameStudio. Draft authored 2026-12-22 by devin-laptop-overseer
(AgentFlow install) for robert-claude-laptop to file - cross-repo adoption follow-up
to AgentFlow PR #1685 (test sharding standard, Robert 2026-12-21 decision).

## 1. Why this exists

`docs/standards/test-sharding.md` (AgentFlow main, merged 1a0f1f77c8): full suites are
split into shards and results merged into one record - "the working standard for every
repo and every agent." The standard's adoption checklist names RFDGameStudio:

> RFDGameStudio - shard the full suite through its runner (pytest plugin or
> `tools/shard`), commit a durations file, gate its merge on the merged green record.

## 2. Scope

RFDGameStudio's test runner layout (pytest? node? mixed - read the repo's manifest/test
config first, do not assume), its merge/verify gate, and the standard doc.

## The work

1. Pick the splitter by repo shape (standard, "A repo adopts it in 3 steps"):
   - pytest suite: add `pytest-split` to the dev group and run with
     `-p directive_queue_mcp.testing_shard`-equivalent flags or plain
     `--shards N --shard-index i --shard-record i.json`;
   - non-pytest: vendor `tools/shard/shard.py` (from AgentFlow main) and give it the
     test files + a per-file `--cmd`.
2. Run N shards on the full suite, each writing a shard record; commit a durations file
   (`.test_durations`) after the first full run.
3. Gate on the merge: the gate's last step is `agentflow verify merge-shards <records>
   --expect-tree "$(git rev-parse HEAD^{tree})" --expect-count <collection count>`;
   upload `merged.json` as the run's evidence. A shard's green alone is never a pass.

## 3. What NOT to do

- Do not weaken, skip or partition tests by hand; the splitter is a pure function of
  collected ids + the durations file.
- Do not change the tests; runner/gate seam only.
- Do not gate on per-shard greens.

## Sandbox needs

- Exec(git rev-parse HEAD^{tree})
- Exec(uv run pytest --version)   # or the repo's runner --version

## 4. Verification

One sharded pass over the full suite producing N records + one merged record; report
counts vs the serial baseline.

## 5. Rules for this run

- NON-INTERACTIVE: a refused tool call ends the run. Report a refusal; do not retry another way.
- Work on `directive/rfdgamestudio-adopt-test-sharding`; never commit or push to main/master.
- Status row: `Review` when every criterion is met; `Blocked` plus the reason on a refusal.

## 6. Completion criteria

- [ ] Full suite runs sharded with per-shard records; gate requires the merged GREEN.
- [ ] Durations file committed; `merged.json` kept as run evidence.

## 7. Report

Shard count, splitter used, merged counts vs serial baseline, `git diff --stat`. End
with `Follow-ups (not in this directive): <...or "none">`.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Draft |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-adopt-test-sharding |
| Kind | feat |

**Status log**
- 2026-12-22 · devin-laptop-overseer (delegated) · none → Draft — standard adoption checklist item for RFDGameStudio (test-sharding standard, #1685 follow-up).
<!-- queue:end -->
