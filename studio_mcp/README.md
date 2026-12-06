# studio_mcp

`RFDStudioMCP` — the studio's MCP server. It exposes the Lua game runtime
and the AI-Studio-to-arcade pipeline to Claude as a set of tools, built on
FastMCP and served over SSE on port 8025 inside a small Starlette app with
a `/health` endpoint.

## Running

```bash
uv run studio-mcp
uv run uvicorn studio_mcp.server:asgi_app --host 0.0.0.0 --port 8025
```

`GET /health` returns `{"status": "ok", "service": "RFDStudioMCP", "port": 8025}`.

## Tools

Seventeen tools are registered in `server.py`. All are defined in `tools.py`
except `studio_scaffold_game`, which lives in `scaffold.py`. Every tool
returns a dict; errors come back as `{"error": str, "tool": str}` — no
exceptions reach the MCP client.

Game-session tools — call `studio_load_game` once, then pass the returned
`session_id` to the rest:

- `studio_load_game`, `studio_call`, `studio_get_schema`,
  `studio_get_systems`, `studio_get_state` — drive a `games/<id>/`
  four-file game (data.yaml, ui.yaml, logic.lua, systems.yaml) through
  the Lua runtime
- `studio_run_headless`, `studio_validate_game`, `studio_run_tests`,
  `studio_balance_report` — validation, test runs and balance analysis
- `studio_screenshot`, `studio_build` — PyGame frame capture and vite build

Pipeline tools:

- `studio_process_intake`, `studio_promote_to_examples`,
  `studio_scaffold_game` — AI Studio zip drop → intake → `examples/` →
  `ts/src/games/` scaffold (ADR-012 Stage 3)
- `studio_write_arcade_index`, `studio_write_arcade_page`,
  `studio_deploy_arcade` — arcade site pages, then copy `dist/` into the
  site repo and deploy

Sessions are held in memory (`session_store.py`) and do not survive a
server restart; a client must call `studio_load_game` at the start of
every session.

## Modules and subpackages

- `tools.py` — tool implementations
- `server.py` — FastMCP instance and ASGI app
- `session_store.py` — in-memory `session_id` → `GameSession` registry
- `paths.py` — sibling-repo locations (`RFD_REPOS_ROOT`, per-repo env vars)
- `intake.py` — hash, version and timeline incoming AI Studio zips
- `scaffold.py` — ADR-012 Stage 3 skeleton generator
- `verify.py` — Tier 1 (on-disk) and Tier 2 (headless-browser) deploy checks
- `publishing.py` — the studio's side of itch.io publishing; the butler push
  itself lives in `packages/itch_publisher`
- `game_metadata.py` — git-derived date/version extraction for the arcade
  lobby, written to `ts/src/games/game-metadata.json`
- `demos/` — import AI Studio demos; derive demo lists from the registry
- `zip_verify/` — read-only verification of AI Studio zip exports
- `pipeline_audit/` — read-only evidence collection for the
  AI-Studio-to-arcade flow
- `import_fixer/` — cataloged repair patterns, rung 1 of the progressive
  trust ladder
- `creature_session/` — anyCreature generative session orchestration

## Dependencies

- `studio/` (same repo) — `load_game` and `LuaError`, the lupa-backed Lua
  runtime
- `mcp` (FastMCP), `starlette`, `uvicorn`, `pyyaml`
- `pygame-ce` for `studio_screenshot`, `playwright` for Tier 2 verification
- `itch-publisher` (uv workspace package) for itch.io pushes
- Sibling repos resolved by `paths.py` — next to this repo by default,
  overridable with `RFD_REPOS_ROOT` or a per-repo env var such as
  `SITE_REPO_PATH`; `GAMES_DIR` overrides the games root

## Tests

```bash
uv run pytest studio_mcp
```

Tests live beside the code in `*/tests/` folders; the `pipeline_audit` and
`zip_verify` suites are also listed in `pyproject.toml` `testpaths`.
