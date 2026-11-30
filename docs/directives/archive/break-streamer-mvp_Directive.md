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
| Branch | directive/rfdgamestudio-archive-break-streamer-mvp-directive |
| Base branch | - |
| Base commit | 7c2e384f2609a96a1aa20c7c78cd40ff28db2c84 |

**Status log**
- 2026-09-23 00:42 · agentflow-tick · none → Queued — suggested by heartbeat: AI-Studio-origin track (see ZipVerifyReport_break-streamer-mvp.md); not an in-repo Devin/Claude build task
- 2026-09-28 19:27 · devin-overseer (delegated) · Queued → Approved — lint override: robert-assigned row, nothing dispatches; the file is a bare pitch (only a Queue heading) - Verification section genuinely absent, flagged for a real fix rather than hidden
- 2026-11-30 08:12 · devin-overseer (delegated) · assignee robert -> devin — Robert 2026-11-30: all open robert-assigned work moves to Devin/Claude; robert removed as assignee option.; under delegate.envelope
- 2026-11-30 08:51 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-archive-break-streamer-mvp-directive; lane=default; model=swe-2-high; perm=accept-edits; persona=steady-builder; agent_id=01M8PBJSHSHPKVCW45ZSM3ZDN7
- 2026-11-30 09:03 · dispatcher · launched pid=15684; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-archive-break-streamer-mvp-directive; copied ts/src/games/game-metadata.json; provisioned: uv sync --frozen; permission-mode=accept-edits (no `## Sandbox needs` — default deny)
<!-- queue:end -->
