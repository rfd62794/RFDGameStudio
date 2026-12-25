# Studio: build-stamp.json must cover additive single-game uploads

Size: S. Repo: RFDGameStudio. Draft filed 2026-12-23 by opencode-laptop-overseer
(robert-claude-laptop install), Robert-approved follow-up to the 2026-12-22 a2ui_demo deploy.

## 1. Why this exists (observed, not theorized)

On 2026-12-22 the Shoal arcade folder was updated by an additive single-game upload
(new build at main b937f4ae copied over /arcade/shoal/, no delete pass - the a2ui_demo
deploy report, mail #900845). The live folder now serves b937f4ae content (asset hashes
verified: index-Bnu4vFL5.js / index-Dmh1jvn3.css), but `/arcade/shoal/build-stamp.json`
still reads the 2026-12-18 build (commit 1a825a40, digest 08ecf989...). The stamp writer
ran on 12-18 but nothing rewrote it on the 12-22 additive upload.

## 2. The code path

`studio_mcp/tools.py::studio_deploy_arcade` is the deploy entry (the a2ui vite config
documents it: "studio_deploy_arcade copies to /arcade/a2ui_demo/ like any standalone
build"), and the stamp-recording behavior is already tested:
`test_studio_deploy_arcade_records_deployed_version_on_success`. The gap: that stamp
step runs only on the tool's full-arcade deploy path. A manual or scripted additive
upload of one game's dist folder never passes through the stamp writer, so the previous
stamp survives and mislabels the live content.

## The work

1. Extract the stamp write (commit + built_at + digest) into a callable step inside
   `studio_mcp/tools.py` - same writer, same digest algorithm, never hand-computed.
2. Cover the additive path: a small flag/subcommand on `studio_deploy_arcade` (e.g.
   `--game <name> --commit <sha>`) that performs an additive single-game upload AND
   rewrites that game's `build-stamp.json` through the same code.
3. Extend the test suite: a sibling to the existing version-recording test that drives
   the additive path and asserts the stamp's commit/built_at/digest update and that no
   other game's stamp is touched.

## 3. What NOT to do

- Do not change the digest algorithm or hand-write stamps.
- Do not add a delete pass to additive uploads; additive means additive.
- Do not touch gate/src or any host-side rule; this is repo tooling only.

## 4. Verification

The new test green plus the repo's check (`powershell -NoProfile -File scripts/check.ps1`
scoped to the touched paths). Normal gates: independent review + green full run on the
exact head before merge.

## 5. Completion criteria

- [ ] Additive single-game uploads rewrite the target game's build-stamp.json.
- [ ] Existing full-arcade stamp behavior unchanged (existing test still green).
- [ ] New additive-path test green.

## 6. Report

Diff summary + test tails. End with `Follow-ups (not in this directive): <...or "none">`.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Blocked |
| Assigned to | devin |
| Branch | directive/studio-deploy-arcade-stamp-additive |
| Base branch | - |
| Base commit | e23be90040fb8cb3ed7cca78ee9b00a0822a119c |
| Kind | fix |

**Status log**
- 2026-12-23 · opencode-laptop-overseer · none → Draft — stamp mislabel observed live on 2026-12-22 additive Shoal upload (a2ui deploy report #900845).
- 2026-12-22 22:14 · agy-laptop-overseer (delegated) · Draft → Queued — Robert 2026-12-22 22:09 ET standing approval (#905029); reversible via set_directive_status Draft; under delegate.envelope
- 2026-12-22 22:15 · agy-laptop-overseer (delegated) · Queued → Approved — under delegate.band-normal, delegate.rate-limit
- 2026-12-25 01:00 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--studio-deploy-arcade-stamp-additive; base origin/main (local main differs); lane=default; model=swe-2-1-high; perm=accept-edits; persona=steady-builder; agent_id=01MANWHXXVJEMKJS5NF5P587AT
- 2026-12-25 01:02 · dispatcher · launched pid=11224; worktree C:\GitHub\.worktrees\RFDGameStudio--studio-deploy-arcade-stamp-additive; copied ts/src/games/game-metadata.json; provisioned: uv sync --frozen; permission-mode=accept-edits (no `## Sandbox needs` — default deny)
- 2026-12-25 01:12 · devin · In progress → Blocked — Refused command: powershell -NoProfile -File scripts/check.ps1 -Affected -AffectedBranch directive/studio-deploy-arcade-stamp-additive
<!-- queue:end -->
