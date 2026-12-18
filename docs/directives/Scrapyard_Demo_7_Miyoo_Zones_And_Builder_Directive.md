# Scrapyard demo 7: title menu, builder and zone select on the Miyoo (Size M)

**Draft.** Not queued, approved or dispatched. Milestone M3.

**Depends on:** directives `Scrapyard_Demo_3`, `Scrapyard_Demo_5` and `Scrapyard_Demo_6` merged (the
last with sprite approvals), and no other builder in `hosts/miyoo`. **Base branch:** `main` after
them. If `games/chimera_scrapyard/zones.lua` is missing, STOP and write why.

**Read first:** `AGENTS.md`, `docs/superpowers/specs/2026-11-29-chimera-scrapyard-demo-design.md`
(sections 4, 8, 10), `games/chimera_scrapyard/`, `hosts/miyoo/screens/chimera_scrapyard.lua`,
`hosts/core/src/` (shared runtime; device-only code stays in `hosts/miyoo/src/`: device.rs, keys.rs, main.rs; PC window in `hosts/pc/`), and "Part B: handheld UI system" of
`docs/directives/Shape_Art_Kit_And_Handheld_UI_Directive.md` if it is on the base (layouts and focus
rules only; build no art kit).

## 1. Why this exists

After directive 5 the rules offer difficulties, a budget, 30 parts and three zones with risk; the
device shows only one fight. The owner asked to select a zone with its risk for the current machine.

## 2. Scope

1. `hosts/miyoo/screens/chimera_scrapyard.lua`
2. `hosts/core/src/` (shared runtime; device-only code stays in `hosts/miyoo/src/`: device.rs, keys.rs, main.rs; PC window in `hosts/pc/`) (new panel kinds, a `tick` intent)
3. `tests/test_miyoo_scrapyard_screen.py`, host tests, Scrapyard scenarios and goldens,
   `hosts/miyoo/README.md`

## 3. The work

1. **Title:** Play and Tutorial (replacing Learn and Skip as the start screen; the first visit
   highlights Tutorial). Quit stays on the START menu.
2. **Builder:** pick a difficulty; six slots; for a slot, the parts you hold (the starter six and
   parts salvaged this session) with a comparison to the fitted one; a budget meter showing cost and
   cap; active set bonuses; two skills from those unlocked. An over-budget choice shows the rules'
   reason and cannot be fitted. A damaged slot offers repair, showing the part to be spent and health
   before and after. Every number comes from the rules.
3. **Zone select:** the three zones with name, type, description, brand, risk label, win percentage
   and reason. Assess a few fights per `tick` and show progress; input stays responsive. A zone can
   be entered before its assessment finishes.
4. **Host:** a view may set `tick = true`; the host then sends the intent `tick` after drawing when
   no button is waiting, and never otherwise. Add only the panel kinds these screens need (list with
   preview, meter, risk badge). Risk is shown by word as well as colour.
5. After a won fight: salvage, builder, zone select. After a lost fight: back to the title.
6. Bump `screen.version`.

## 4. What NOT to do

No map, run or saving. No change to `games/`, `engine/`, `ts/` or sprites. No rule in the
screen or host. The tutorial script is unchanged and still completes.

## 5. Verification

```
uv run pytest -q tests/test_miyoo_scrapyard_screen.py tests/test_chimera_scrapyard_tutorial.py
uv run pytest -q -m "not e2e and not slow"
powershell -File hosts/miyoo/scripts/build.ps1 -Test -Package -Game chimera_scrapyard
```

Expected: all pass, 0 failed. Host tests: every screen's rectangles stay on screen without overlap at
the longest strings; focus reaches every control and B returns from it; `tick` is sent only when
asked; headless scenarios cover title, builder with a refusal and a repair, all three zones, a fight, salvage and
return.

The full command needs the TypeScript node_modules folder under `ts/`. Without it, collection fails
in `tests/test_game_metadata.py` with `registry export failed` (seen November 29, 2026); if that
happens, STOP and report. Do not install anything.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
  If the Docker image is missing, STOP and report.
- Read nothing outside the worktree. Do not search for a missing file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- No new dependency; scratch only in `.devin-scratch/`.
- Public repository: no secrets, private names, device addresses or machine paths.
- Do not weaken a test. Merging waits for 0 failed. Claim no device.
- Status row: Review only when every box below is met.

## 7. Completion criteria

- [ ] Title, builder and zone screens play headless on the real rules
- [ ] Tutorial still completes
- [ ] Layout and focus tests pass; changed frames listed for the visual check
- [ ] Log reports time per tick and per full assessment

## Report

Pull request body: test tails, frame list, timing figures, anything cramped at 640x480. Controller
afterwards: visual check, device capture, assessment time on the device.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | devin |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-12-02 14:17 · agentflow-tick · none → Queued — suggested by heartbeat: Hold dispatch until Demo 3, 5 and 6 (with sprite approvals) are merged and hosts/miyoo is free.
<!-- queue:end -->
