"""Shared helpers for tests/test_framework*.py."""

import json

from studio.framework_runtime import framework_sources, run_lua

BACKEND_PARAMS = ["lua53", "lua54", "fengari"]

SOURCES = framework_sources()


def lua_json(backend: str, body: str):
    """Run a Lua chunk body that returns a value; get it back decoded from the framework's own JSON."""
    text = run_lua(backend, SOURCES, f"Framework.json.encode((function() {body} end)())")
    return json.loads(text)
