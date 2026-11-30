**Current State of Play:** Ready to code the Break Streamer MVP UI and Loop. We are utilizing the 'Divert' (Slot Selling) mechanic for maximum economic realism.

**Directive:** You are the Lead Engine Architect.
1. Write the HTML/CSS scaffolding that contains BOTH the `div#off-stream-ui` and `div#on-stream-ui`. Include the CSS classes required to toggle them (`.hidden { display: none; }`).
2. Write the TS/JS controller logic that handles the FSM transition: clicking "GO LIVE" hides the back office, starts the 60-second timer, and reveals the stream overlay.
3. Write the exact CSS required to composite a card: A relative container `div`, an absolute `img` for the Base Creature (Layer 1), and an absolute `img` for the Variant Frame (Layer 2) stacked exactly on top of each other.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | In progress |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-archive-break-streamer-directive |
| Base branch | - |
| Base commit | 4628793d463863861a9715528c347e70825e201f |

**Status log**
- 2026-09-23 00:44 · agentflow-tick · none → Queued — suggested by heartbeat: Test fixture for AI Studio zip verification (see Stage2Test directive), not an in-repo build task; matching zip report is BLOCKED — needs Robert's call.
- 2026-09-27 09:06 · robert-claude-laptop · Queued → Approved — lint override: Robert 2026-09-27 said Proceed; this is an AI-Studio prompt fixture assigned to robert (nothing dispatches), verified via the Stage2Test/ZipVerifier directives
- 2026-11-30 08:12 · devin-overseer (delegated) · assignee robert -> devin — Robert 2026-11-30: all open robert-assigned work moves to Devin/Claude; robert removed as assignee option. Reassigning per standing grant (recommendation taken, documented in decisions register).; under delegate.envelope
- 2026-11-30 08:22 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-archive-break-streamer-directive; lane=default; model=swe-2-high; perm=accept-edits; persona=steady-builder; agent_id=01M8P9YWMXT9T075YWWP355FPV
- 2026-11-30 08:23 · dispatcher · In progress → Approved — dispatch rolled back: flow hard-stopped (stage worktree)
- 2026-11-30 08:29 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-archive-break-streamer-directive; lane=default; model=swe-2-high; perm=accept-edits; persona=steady-builder; agent_id=01M8PAA1ACYG61YMR7RJZ70WVS
- 2026-11-30 08:29 · dispatcher · In progress → Approved — dispatch rolled back: flow hard-stopped (stage provision)
- 2026-11-30 08:34 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-archive-break-streamer-directive; lane=default; model=swe-2-high; perm=accept-edits; persona=steady-builder; agent_id=01M8PAKT2AMDXQ5GEW3QS7FTR6
- 2026-11-30 08:50 · dispatcher · launched pid=24048; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-archive-break-streamer-directive; resynced: merged main into directive/rfdgamestudio-archive-break-streamer-directive (1 commit(s), clean); provisioned: uv sync --frozen; permission-mode=accept-edits (no `## Sandbox needs` — default deny)
<!-- queue:end -->
