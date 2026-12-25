"""executor.py — Wraps lupa. All lupa imports are contained here.

Rules:
- No other file imports lupa directly.
- Lua table objects never escape this module; call() always returns plain Python.
- RNG seed is set at Executor construction time: every VM loads engine/framework/rng.lua
  first and reseeds Framework.rng's default instance (RNG Option 2). Game Lua never calls
  the VM's own random functions (tests/test_no_math_random.py enforces it).
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

try:
    from lupa import LuaRuntime
    _LUPA_AVAILABLE = True
except ImportError:
    _LUPA_AVAILABLE = False
    LuaRuntime = None  # type: ignore[assignment,misc]


RNG_LUA = Path(__file__).resolve().parent.parent / "engine" / "framework" / "rng.lua"


class LuaError(Exception):
    """Raised on Lua runtime errors or missing functions."""


def _require_lupa() -> None:
    if not _LUPA_AVAILABLE:
        raise LuaError("lupa is required. Install with: pip install lupa")


def _is_lua_table(obj: Any) -> bool:
    """Version-agnostic duck-type check for lupa table proxies."""
    return (
        hasattr(obj, "items")
        and hasattr(obj, "keys")
        and "Table" in type(obj).__name__
    )


# Leaf types that neither converter ever changes: neither function touches a
# plain str/int/float/bool/None, so the hot loops below pass them straight
# through without a call (most of a game state's values are leaves). Exact
# types only: a subclass still takes the full, original path.
_LEAF_TYPES = frozenset({str, int, float, bool, type(None)})


def _to_python(obj: Any) -> Any:
    """Recursively convert lupa table proxies to plain Python dicts/lists."""
    if type(obj) in _LEAF_TYPES:
        return obj
    if isinstance(obj, tuple):
        return tuple(_to_python(v) for v in obj)
    if not _is_lua_table(obj):
        return obj
    leaf = _LEAF_TYPES
    items = list(obj.items())
    if items and all(isinstance(k, int) for k, _ in items):
        keys = sorted(k for k, _ in items)
        if keys == list(range(1, len(keys) + 1)):
            return [v if type(v) in leaf else _to_python(v) for _, v in sorted(items)]
    return {k: (v if type(v) in leaf else _to_python(v)) for k, v in items}


def _to_lua_with(table_from: Any, obj: Any) -> Any:
    """Recursively convert Python dicts/lists to Lua tables with `table_from`."""
    leaf = _LEAF_TYPES
    if isinstance(obj, dict):
        return table_from(
            {k: (v if type(v) in leaf else _to_lua_with(table_from, v)) for k, v in obj.items()}
        )
    if isinstance(obj, list):
        return table_from(
            [v if type(v) in leaf else _to_lua_with(table_from, v) for v in obj]
        )
    return obj


class Executor:
    """Manages a Lua VM loaded with a game's logic.lua.

    The RNG is seeded at construction — tests always pass seed=42.
    """

    def __init__(self, lua_source: str, seed: int = 42, engine_source: str = "") -> None:
        _require_lupa()
        self._lua = LuaRuntime(unpack_returned_tuples=True)
        self._lua.execute(RNG_LUA.read_text(encoding="utf-8"))
        self.seed(seed)
        if engine_source:
            full_source = engine_source + "\n\n" + lua_source
        else:
            full_source = lua_source
        self._lua.execute(full_source)

    def seed(self, seed: int) -> None:
        """Reseed the VM's default Framework.rng instance (what seeding the VM's global random used to do)."""
        self._lua.globals().Framework.rng.seed_default(seed)

    def _to_lua(self, obj: Any) -> Any:
        """Recursively convert Python dicts/lists to Lua tables."""
        return _to_lua_with(self._lua.table_from, obj)

    def call(self, fn_name: str, *args: Any) -> Any:
        """Call a Lua function by name with positional args.

        Converts Python dicts to Lua tables automatically.
        Returns plain Python objects — no lupa table proxies leak out.
        Raises :class:`LuaError` on Lua runtime errors.
        Raises :class:`AttributeError` if fn_name does not exist in Lua globals.
        """
        fn = self._lua.globals()[fn_name]
        if fn is None:
            raise AttributeError(
                f"Lua function '{fn_name}' not found in logic.lua"
            )

        table_from = self._lua.table_from
        converted_args = [_to_lua_with(table_from, a) for a in args]

        try:
            result = fn(*converted_args)
        except Exception as exc:
            raise LuaError(f"Lua error in '{fn_name}': {exc}") from exc

        return _to_python(result)

    def get_global(self, name: str) -> Any:
        """Read a Lua global value and return the Python equivalent."""
        return _to_python(self._lua.globals()[name])
