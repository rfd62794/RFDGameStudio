# studio_mcp

`RFDStudioMCP` — the studio's MCP server. It registers Python functions as
MCP tools for loading Lua-backed games, running validation, test and build
operations, and moving AI Studio zip exports through the studio pipeline.
`server.py` mounts the FastMCP SSE app in a small Starlette app with `/health`.

## Running

```bash
uv run uvicorn studio_mcp.server:asgi_app --host 0.0.0.0 --port 8025
```

`GET /health` returns `{"status": "ok", "service": "RFDStudioMCP", "port": 8025}`.

## Use

When the server is running, MCP clients call the tools through the MCP
protocol; the tests call the same functions directly, without HTTP. This call
sequence is taken from `tests/test_studio_mcp.py`:

```python
from studio_mcp.tools import studio_load_game, studio_call

load = studio_load_game("horse_racing", seed=42)
result = studio_call(load["session_id"], "clamp", {"val": 5, "min_val": 0, "max_val": 10})
assert result["result"] == 5
```

Tool implementations return dicts. Many implementations catch failures and
return a dict with an `error` key; some add `tool` or other context. The code
does not enforce one common error shape, so callers should not rely on every
failure having the same keys.

## Tools

Seventeen tools are registered in `server.py`. Of those, sixteen are defined
in `tools.py`; `studio_scaffold_game` is defined in `scaffold.py` and imported
into `tools.py`. `studio_generate_registry_entry` is also defined in
`tools.py`, but is not registered in `server.py`.

Game-session tools — call `studio_load_game` once, then pass the returned
`session_id` to the session-scoped calls:

- `studio_load_game`, `studio_call`, `studio_get_schema`,
  `studio_get_systems`, `studio_get_state` — load a `games/<id>/` four-file
  game, call Lua functions, and inspect schemas, systems or a `GAME_STATE`
  summary
- `studio_run_headless`, `studio_validate_game`, `studio_run_tests`,
  `studio_balance_report` — repeated Lua calls, four-file validation, pytest
  runs and horse-race balance simulations
- `studio_screenshot`, `studio_build` — PyGame frame capture for
  `horse_racing`, and the arcade vite build

Pipeline tools:

- `studio_process_intake` — hash and version incoming AI Studio zips
- `studio_promote_to_examples` — extract a versioned zip into `examples/`,
  correct its vite base path, build it, and copy the build to the local
  arcade preview
- `studio_scaffold_game` — create the ADR-012 Stage 3 skeleton for a concept
  already in `examples/`
- `studio_write_arcade_index`, `studio_write_arcade_page`,
  `studio_deploy_arcade` — write arcade content pages, copy built arcade
  files into the site repo, then invoke that repo's build and deploy scripts

Sessions are held in memory (`session_store.py`) and do not survive a server
restart; a client must call `studio_load_game` at the start of every session.

## Modules and subpackages

- `tools.py` — most registered tool implementations
- `server.py` — FastMCP instance, tool registration and Starlette ASGI app
- `session_store.py` — in-memory `session_id` → `GameSession` registry
- `paths.py` — sibling-repo locations (`RFD_REPOS_ROOT`, per-repo env vars)
- `intake.py`, `scaffold.py`, `verify.py` — zip intake, Stage 3 scaffolding
  and Tier 1/Tier 2 deploy verification
- `publishing.py`, `game_metadata.py` — studio-side itch.io publishing and
  git-derived arcade metadata
- `demos/` — demo lists and sibling-repo paths derived from the exported TS
  registry
- `zip_verify/` — zip extraction, revision comparison, concept/caller checks
  and verdict reports
- `pipeline_audit/` — repo state, test-floor results, zip inventory and known
  issues assembled into `docs/state/PipelineAuditReport.md` and JSON
- `import_fixer/` — cataloged repair patterns and bounded fix proposals
  written to scratch paths
- `creature_session/` — anyCreature LOW-stage compile, measurement and Gate 1
  repair-loop orchestration

## Dependencies

- `studio/` (same repo) — `load_game`, `GameSession` and `LuaError` from the
  lupa-backed Lua runtime
- `mcp` (FastMCP), `starlette`, `uvicorn` and `pyyaml`
- `pygame-ce` for `studio_screenshot`, `playwright` for Tier 2 verification,
  and `itch-publisher` (uv workspace package) for itch.io pushes
- Node/npm/npx/vite for registry exports, vite builds and the example-promotion
  build path; Windows `cmd` and `robocopy` are also used there
- the site repo's own Python build and deploy scripts for
  `studio_deploy_arcade`
- OpenRouter (`OPENROUTER_API_KEY`) for the `zip_verify`, `import_fixer` and
  `creature_session` code paths that call a model
- sibling repos resolved by `paths.py`, next to this repo by default and
  overridable with `RFD_REPOS_ROOT`, `SITE_REPO_PATH` or `ANYCREATURE_ROOT`;
  `GAMES_DIR` overrides the games root

## Tests

```bash
uv run pytest tests/test_studio_mcp.py studio_mcp/pipeline_audit/tests studio_mcp/zip_verify/tests
```

`tests/test_studio_mcp.py` covers the registered MCP tool functions directly.
Other root-level tests cover intake, scaffolding, deployment and publishing
helpers. The two subpackage suites above are the `studio_mcp` paths listed in
`pyproject.toml` `testpaths`; additional `import_fixer` and
`creature_session` tests live beside the code but are outside that configured
set.
