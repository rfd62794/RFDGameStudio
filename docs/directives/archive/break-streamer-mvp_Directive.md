**Current State of Play:** Ready to code the Break Streamer MVP UI and Loop. We are utilizing the 'Divert' (Slot Selling) mechanic for maximum economic realism.

**Directive:** You are the Lead Engine Architect.
1. Write the HTML/CSS scaffolding that contains BOTH the `div#off-stream-ui` and `div#on-stream-ui`. Include the CSS classes required to toggle them (`.hidden { display: none; }`).
2. Write the TS/JS controller logic that handles the FSM transition: clicking "GO LIVE" hides the back office, starts the 60-second timer, and reveals the stream overlay.
3. Write the exact CSS required to composite a card: A relative container `div`, an absolute `img` for the Base Creature (Layer 1), and an absolute `img` for the Variant Frame (Layer 2) stacked exactly on top of each other.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Done |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-archive-break-streamer-mvp-directive |
| Base branch | - |
| Base commit | 7c2e384f2609a96a1aa20c7c78cd40ff28db2c84 |
| Head commit | 9c4624d30d9964d73f3e67d04189cc1df579590d |
| Head remote | rfd62794/rfdgamestudio |

**Status log**
- 2026-09-23 00:42 · agentflow-tick · none → Queued — suggested by heartbeat: AI-Studio-origin track (see ZipVerifyReport_break-streamer-mvp.md); not an in-repo Devin/Claude build task
- 2026-09-28 19:27 · devin-overseer (delegated) · Queued → Approved — lint override: robert-assigned row, nothing dispatches; the file is a bare pitch (only a Queue heading) - Verification section genuinely absent, flagged for a real fix rather than hidden
- 2026-11-30 08:12 · devin-overseer (delegated) · assignee robert -> devin — Robert 2026-11-30: all open robert-assigned work moves to Devin/Claude; robert removed as assignee option.; under delegate.envelope
- 2026-11-30 08:51 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-archive-break-streamer-mvp-directive; lane=default; model=swe-2-high; perm=accept-edits; persona=steady-builder; agent_id=01M8PBJSHSHPKVCW45ZSM3ZDN7
- 2026-11-30 09:03 · dispatcher · launched pid=15684; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-archive-break-streamer-mvp-directive; copied ts/src/games/game-metadata.json; provisioned: uv sync --frozen; permission-mode=accept-edits (no `## Sandbox needs` — default deny)
- 2026-11-30 09:33 · devin · In progress → Review — Implemented the 3-point pitch in-repo at examples/break-streamer/ (AI-Studio-origin track, outside registry.ts): index.html with #off-stream-ui + #on-stream-ui toggled by .hidden; src/main.ts FSM (GO LIVE hides back office, starts 60s countdown, reveals overlay; END STREAM / timer expiry returns); card-composite CSS (.card-composite relative + absolute .card-layer--base z1 / .card-layer--frame z2) with real SVG layer assets. New vitest ts/tests/test_break_streamer_fsm.ts (6 tests, all pass). Verified: tsc --noEmit clean; full pre-push hook green (pytest 1191 passed/12 skipped; vitest 3000+16 passed). Flag for Robert: the Stage2Test directive left the fate of the two archive directive fixture files open; they are load-bearing for studio_mcp/zip_verify/tests/test_concept_grep.py. [origin] spent: devin 30 min est. n/a
- 2026-12-09 05:58 · claude-hometower-overseer (delegated) · Review → Done — note: review-triage sweep 2026-12-09: PR #315 MERGED; under delegate.done_if_merged
<!-- queue:end -->
