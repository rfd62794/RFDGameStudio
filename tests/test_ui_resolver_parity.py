"""engine/ui/resolver.lua must give the same rectangles as engine/ui/resolver.py."""
from __future__ import annotations

from pathlib import Path

import pytest
from lupa import LuaRuntime

from engine.ui.resolver import resolve_viewport

ROOT = Path(__file__).resolve().parent.parent

# Fixed fractions at two depths, in both directions, mixed with flex.
FIXED_TREE = {
    "direction": "column",
    "children": [
        {"id": "header", "height": 0.10},
        {
            "id": "body",
            "flex": 1,
            "direction": "row",
            "children": [
                {"id": "side", "width": 0.25, "children": [{"id": "side_top", "height": 0.5}]},
                {"id": "main", "flex": 1},
            ],
        },
        {"id": "footer", "height": 0.05},
    ],
}


def _to_lua(lua: LuaRuntime, value: object) -> object:
    if isinstance(value, dict):
        return lua.table_from({k: _to_lua(lua, v) for k, v in value.items()})
    if isinstance(value, list):
        return lua.table_from([_to_lua(lua, v) for v in value])
    return value


@pytest.mark.parametrize("size", [(800, 600), (640, 480), (390, 844)])
def test_lua_matches_python_on_fixed_fractions(size: tuple[int, int]) -> None:
    lua = LuaRuntime(unpack_returned_tuples=True)
    lua.execute((ROOT / "engine" / "ui" / "resolver.lua").read_text(encoding="utf-8"))
    table = lua.globals().resolve_viewport(_to_lua(lua, FIXED_TREE), *size)
    got = [(r["id"], r["x"], r["y"], r["w"], r["h"]) for r in table.values()]
    want = [(b.id, b.x, b.y, b.w, b.h) for b in resolve_viewport(FIXED_TREE, *size)]
    assert [g[0] for g in got] == [w[0] for w in want]
    for g, w in zip(got, want):
        assert g[1:] == pytest.approx(w[1:]), g[0]
