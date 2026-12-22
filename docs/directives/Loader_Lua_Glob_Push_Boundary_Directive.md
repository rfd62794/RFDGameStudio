# Directive: loader.ts `games/**/*.lua` glob trips the ts/ push boundary — diagnose and fix

**Assignee:** devin. **Size:** M. **Kind:** fix.

## Why this exists

Found by stale-Blocked triage 2026-12-22 (the `archive/break-streamer` row): `ts/src/engine/loader.ts:76-77`
bundles every game's Lua source into the TS build via

```ts
const GAME_LUA_FILES = import.meta.glob(
  '../../../games/**/*.lua',
  { query: '?raw', import: 'default', eager: true }
) as Record<string, string>;
```

The glob reaches outside `ts/` into `games/`, and the pre-push hook refuses pushes for `ts/`-touching work —
the leak is still live on main (`loader.ts` last touched `e0f1e44a`, 2026-09-03), so the next directive that
touches `ts/` will hit the same refusal. The glob itself is load-bearing (the comment at loader.ts:70-74:
"all Lua files are embedded as string constants in the bundle. No runtime fetch.") — the fix must keep the
bundling working.

## The work

1. **Reproduce first.** On the directive branch, make a trivial `ts/`-touching commit and run the pre-push
   path (the repo's hook — find it via `git config core.hooksPath`, `.githooks/`, or `package.json` scripts;
   paste the refusing check's name and exact output in the report).
2. Name the check that refuses and why the glob trips it (candidates to verify, not assume: the kit
   private-terms guard `ts/tests/test_kit_private_terms.ts`, an engine-purity/boundary test, or a hook-side
   path scan). State file:line for the rule.
3. Fix so `ts/` pushes pass again WITHOUT dropping games' Lua from the bundle. Acceptable shapes (pick the
   smallest that satisfies the named check): move the glob to a file the check does not scan, generate the
   file list at build time into `ts/` (a checked-in manifest the glob reads), or scope the check to exclude
   this declared crossing. Do not weaken the check for everything else.
4. Prove it: the reproduction push passes; `npm test` (vitest) and `npm run build` in `ts/` stay green;
   a Lua-backed game's bundle still contains its Lua (name the test or build artifact that shows it).

## What NOT to do

- Do not delete or neuter the glob's coverage — every `games/**/*.lua` file must still reach the bundle.
- Do not edit `games/` Lua sources, `engine/` Lua modules, or the boundary test's rules for other crossings.
- No new dependencies; no network fetches.

## Verification

```
cd ts && npm test && npm run build
uv run pytest -q tests/ -k "loader or lua or bundle"   # if loader tests exist; else the vitest suite above is the gate
```

## Sandbox needs

- Exec(npm test)
- Exec(npm run build)
- Exec(uv run)
- Exec(cd ts)
- Exec(git status)
- Exec(git diff)
- Exec(git log)
- Exec(git add)
- Exec(git commit)
- Exec(git push)

## Completion criteria

- [ ] The refusing check is named with file:line and reproduced output.
- [ ] A `ts/`-touching push passes the hook on the directive branch.
- [ ] Games' Lua still bundles (proof named in the report).
- [ ] `npm test` and `npm run build` green in `ts/`.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | devin |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-12-21 21:34 · agentflow-tick · none → Queued — suggested by heartbeat: Suggest devin; add git push and uv run to Sandbox needs, or accept a direct hook run as proof.
<!-- queue:end -->
