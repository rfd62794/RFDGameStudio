"""framework_runtime.py: runs framework games on every supported Lua runtime.

Backends: lupa's Lua 5.3 and 5.4 builds, and fengari (Lua 5.3 in JavaScript,
the runtime the browser uses) through Node. All three are driven the same way:
load the framework files, then the game's Lua files, then call the harness with
one JSON text and read one JSON text back. Nothing else crosses the boundary.
"""

from __future__ import annotations

import importlib
import json
import os
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

REPO = Path(__file__).resolve().parent.parent
FRAMEWORK_DIR = REPO / "engine" / "framework"
FRAMEWORK_ORDER = ["json", "rng", "events", "scene", "focus", "save", "view", "harness"]
FENGARI_DIR = REPO / "ts" / "node_modules" / "fengari"
FENGARI_RUNNER = Path(__file__).parent / "fengari_run.js"

BACKENDS = ("lua53", "lua54", "fengari")

# CPU seconds used by every fengari node process this Python process has run,
# as each one reports it. Callers that budget work (studio.dev) read the
# difference around a cycle, the same way on every OS.
_helper_cpu_seconds = 0.0


def helper_cpu_seconds() -> float:
    """Total CPU seconds reported by the helper processes (fengari's node) run so far."""
    return _helper_cpu_seconds


class FrameworkLuaError(Exception):
    """Lua failed to load or run. The message names the file and line when Lua gave them."""


@dataclass(frozen=True)
class Source:
    name: str
    text: str


def framework_sources() -> list[Source]:
    return [
        Source(f"engine/framework/{n}.lua", (FRAMEWORK_DIR / f"{n}.lua").read_text(encoding="utf-8"))
        for n in FRAMEWORK_ORDER
    ]


def game_sources(game_dir: Path) -> list[Source]:
    """The game's own Lua, in the order systems.yaml lists it (default logic.lua)."""
    systems = yaml.safe_load((game_dir / "systems.yaml").read_text(encoding="utf-8")) or {}
    files = systems.get("lua_files") or ["logic.lua"]
    out = []
    for rel in files:
        path = game_dir / rel
        if not path.exists():
            raise FileNotFoundError(f"lua_files entry not found: {path}")
        out.append(Source(f"{game_dir.name}/{rel}", path.read_text(encoding="utf-8")))
    return out


def fengari_available() -> bool:
    return shutil.which("node") is not None and (FENGARI_DIR / "package.json").exists()


def available_backends() -> list[str]:
    return [b for b in BACKENDS if b != "fengari" or fengari_available()]


def _run_lupa(version: str, sources: list[Source], request: str) -> str:
    from lupa import LuaError

    lua = importlib.import_module(f"lupa.{version}").LuaRuntime(unpack_returned_tuples=True)
    loader = lua.eval("function(src, name) return load(src, '@' .. name) end")
    try:
        for src in sources:
            loaded = loader(src.text, src.name)
            if isinstance(loaded, tuple):
                raise FrameworkLuaError(str(loaded[1]))
            loaded()
        return lua.eval("function(r) return Framework.harness.run(r) end")(request)
    except LuaError as exc:
        raise FrameworkLuaError(str(exc)) from exc


def _run_fengari(sources: list[Source], request: str) -> str:
    global _helper_cpu_seconds
    if not fengari_available():
        raise FrameworkLuaError("fengari is not installed (run npm ci in ts/)")
    job = json.dumps({"sources": [{"name": s.name, "text": s.text} for s in sources], "request": request})
    env = dict(os.environ, FENGARI_PATH=str(FENGARI_DIR))
    proc = subprocess.run(
        ["node", str(FENGARI_RUNNER)], input=job, capture_output=True, text=True, env=env, timeout=60
    )
    if proc.returncode != 0:
        raise FrameworkLuaError(f"node failed: {proc.stderr.strip()[:500]}")
    reply = json.loads(proc.stdout)
    _helper_cpu_seconds += float(reply.get("cpu_seconds", 0.0))
    if not reply["ok"]:
        raise FrameworkLuaError(reply["error"])
    return reply["result"]


def run_harness(backend: str, sources: list[Source], request: dict[str, Any]) -> str:
    """Run the harness; returns the raw JSON text so runtimes can be compared byte for byte."""
    text = json.dumps(request, sort_keys=True)
    if backend == "fengari":
        return _run_fengari(sources, text)
    if backend in ("lua53", "lua54"):
        return _run_lupa(backend, sources, text)
    raise ValueError(f"unknown backend {backend!r}")


def run_lua(backend: str, sources: list[Source], expression: str) -> str:
    """Evaluate one Lua expression after loading sources and return it as text. For unit tests."""
    probe = Source("probe.lua", f"function __probe() return {expression} end\n"
                                "Framework.harness = {run = function() return __probe() end}")
    return run_harness(backend, [*sources, probe], {})
