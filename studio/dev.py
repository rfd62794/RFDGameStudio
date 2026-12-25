"""dev.py: fast iteration for a framework game.

    uv run python -m studio.dev <id>            watch and rebuild on every save
    uv run python -m studio.dev <id> --once     run one cycle and exit (0 ok, 1 errors)

Watches the game's folder (data, ui, rules, assets, replay) and the framework.
On a change it: validates the schemas, checks the Lua compiles, runs the
contract suite for that game on every Lua runtime, replays the recorded intent
script, and writes the resulting screen descriptions. Errors name file and
line. A failed cycle leaves the last good output untouched.

Output: <out>/<id>/screens.json (last good screens) and <out>/<id>/report.json.
Hosts that hot-reload read screens.json; see docs/GAME_FRAMEWORK.md.
"""

from __future__ import annotations

import argparse
import importlib
import json
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path

from studio.contract import check_game
from studio.framework_runtime import (
    FRAMEWORK_DIR,
    available_backends,
    framework_sources,
    game_sources,
    helper_cpu_seconds,
)

REPO = Path(__file__).resolve().parent.parent
DEFAULT_OUT = REPO / "build" / "dev"
TARGET_SECONDS = 3.0


def cpu_seconds() -> float:
    """CPU time spent on cycle work so far: this process plus the helper
    processes it ran (fengari's node). Unlike wall time it does not grow when
    other programs share the CPU, so it is what the tests hold to their own
    CPU budget (CPU_BUDGET_SECONDS in tests/test_framework_dev.py), not to the
    3 s target."""
    return time.process_time() + helper_cpu_seconds()


@dataclass
class CycleResult:
    ok: bool
    seconds: float  # wall time, what a person waits; grows with machine load
    errors: list[str] = field(default_factory=list)
    screens: int = 0
    backends: list[str] = field(default_factory=list)
    kept_last_good: bool = False
    cpu_seconds: float = 0.0  # CPU time of the work itself; follows the work done far more closely than wall time, but still varies with load

    def summary(self) -> str:
        if self.ok:
            return f"ok   {self.seconds:.2f}s  6/6 checks on {', '.join(self.backends)}  {self.screens} screens written"
        head = f"FAIL {self.seconds:.2f}s  {len(self.errors)} problem(s)" + ("  (last good output kept)" if self.kept_last_good else "")
        return "\n".join([head, *[f"  {e}" for e in self.errors]])


def lua_syntax_errors(game_dir: Path) -> list[str]:
    """Compile every framework and game Lua file; return 'file:line: message' strings."""
    errors = []
    try:
        game = game_sources(game_dir)
    except (FileNotFoundError, OSError) as exc:
        return [str(exc)]
    for version in ("lua53", "lua54"):
        lua = importlib.import_module(f"lupa.{version}").LuaRuntime(unpack_returned_tuples=True)
        loader = lua.eval("function(src, name) return load(src, '@' .. name) end")
        for src in [*framework_sources(), *game]:
            loaded = loader(src.text, src.name)
            if isinstance(loaded, tuple):
                msg = str(loaded[1])
                if msg not in errors:
                    errors.append(msg)
        if errors:
            break
    return errors


def run_cycle(game_id: str, games_dir: Path, out_dir: Path, backends: list[str] | None = None) -> CycleResult:
    start = time.perf_counter()
    cpu_start = cpu_seconds()
    backends = backends or available_backends()
    result_dir = out_dir / game_id
    had_output = (result_dir / "screens.json").exists()

    def finish(errors: list[str], screens: int = 0) -> CycleResult:
        res = CycleResult(
            ok=not errors,
            seconds=time.perf_counter() - start,
            errors=errors,
            screens=screens,
            backends=backends,
            kept_last_good=bool(errors) and had_output,
            cpu_seconds=cpu_seconds() - cpu_start,
        )
        result_dir.mkdir(parents=True, exist_ok=True)
        (result_dir / "report.json").write_text(
            json.dumps({"ok": res.ok, "seconds": round(res.seconds, 3), "cpu_seconds": round(res.cpu_seconds, 3), "errors": errors, "screens": screens}, indent=2),
            encoding="utf-8",
        )
        return res

    game_dir = games_dir / game_id
    if not game_dir.is_dir():
        return finish([f"{game_dir}: game folder not found"])
    errors = lua_syntax_errors(game_dir) if (game_dir / "systems.yaml").exists() else []
    if errors:
        return finish(errors)
    report = check_game(game_id, games_dir, backends)
    if not report.ok:
        return finish(report.lines())

    out = report.outputs[backends[0]]
    screens = [{"step": 0, "intent": None, "events": [], "view": out["initial_view"]}]
    screens += [{k: f[k] for k in ("step", "intent", "events", "view")} for f in out["frames"]]
    result_dir.mkdir(parents=True, exist_ok=True)
    tmp = result_dir / "screens.json.tmp"
    tmp.write_text(json.dumps({"game": game_id, "screens": screens}, indent=1, sort_keys=True), encoding="utf-8")
    tmp.replace(result_dir / "screens.json")
    return finish([], len(screens))


def snapshot(game_dir: Path) -> dict[str, tuple[int, int]]:
    files = [p for p in game_dir.rglob("*") if p.is_file()]
    files += list(FRAMEWORK_DIR.glob("*.lua"))
    snap = {}
    for p in files:
        try:
            st = p.stat()
        except OSError:
            continue
        snap[str(p)] = (st.st_mtime_ns, st.st_size)
    return snap


def watch(game_id: str, games_dir: Path, out_dir: Path, backends: list[str] | None, interval: float, max_cycles: int | None = None) -> int:
    game_dir = games_dir / game_id
    last = None
    cycles = 0
    while True:
        snap = snapshot(game_dir) if game_dir.is_dir() else {}
        if snap != last:
            if last is not None:
                changed = sorted(Path(p).name for p in set(snap) | set(last) if snap.get(p) != last.get(p))
                print(f"changed: {', '.join(changed)}", flush=True)
            last = snap
            res = run_cycle(game_id, games_dir, out_dir, backends)
            print(res.summary(), flush=True)
            if res.seconds > TARGET_SECONDS:
                print(f"note: cycle took longer than the {TARGET_SECONDS:.0f}s target", flush=True)
            cycles += 1
            if max_cycles and cycles >= max_cycles:
                return 0
        time.sleep(interval)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="studio.dev", description=__doc__.split("\n\n")[0])
    ap.add_argument("id")
    ap.add_argument("--games-dir", type=Path, default=REPO / "games")
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--interval", type=float, default=0.1, help="seconds between file checks")
    ap.add_argument("--once", action="store_true", help="run one cycle and exit")
    ap.add_argument("--fast", action="store_true", help="skip fengari (Lua 5.3 only) for the quickest loop")
    args = ap.parse_args(argv)
    backends = ["lua53", "lua54"] if args.fast else None
    if args.once:
        res = run_cycle(args.id, args.games_dir, args.out, backends)
        print(res.summary())
        return 0 if res.ok else 1
    print(f"watching {args.games_dir / args.id} (Ctrl+C to stop)", flush=True)
    try:
        return watch(args.id, args.games_dir, args.out, backends, args.interval)
    except KeyboardInterrupt:
        return 0


if __name__ == "__main__":
    sys.exit(main())
