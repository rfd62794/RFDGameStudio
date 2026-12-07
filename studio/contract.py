"""contract.py: the contract suite every framework game passes.

check_game() runs six checks and returns a ContractReport; nothing here prints
or exits, so pytest and studio.dev both call it. The checks:

  loads         files parse, schemas hold, Lua compiles, Game table is complete
  determinism   the recorded replay gives identical output twice and on every runtime
  save          save and load round trip, resume equals straight play, bad saves refused
  scenes        every scene reachable, none a trap, no transition to a missing scene
  screens       every screen description valid at 640x480 and phone portrait
  no_host_calls rules call nothing from a host (clock, files, graphics, global random)
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml

from engine.ui.resolver import resolve_viewport
from studio.framework_runtime import (
    FrameworkLuaError,
    Source,
    available_backends,
    framework_sources,
    game_sources,
    run_harness,
)
from studio.validator import ValidationError, validate_data

VIEWPORTS = {"landscape_640x480": (640, 480), "phone_portrait_360x800": (360, 800)}
MIN_SLOT_W = 40
MIN_SLOT_H = 16
CHECKS = ("loads", "determinism", "save", "scenes", "screens", "no_host_calls")
SLOT_TYPES = ("text", "button", "list", "grid", "tabs", "modal", "bar", "image", "panel")

FORBIDDEN = [
    (r"\bos\s*\.\s*(time|clock|date|getenv|execute|exit|remove|rename|tmpname)\b", "reads the clock or the machine"),
    (r"\bio\s*\.", "does file or console I/O"),
    (r"\bprint\s*\(", "prints"),
    (r"\b(dofile|loadfile|require|package)\b", "loads code from outside the game"),
    (r"\bmath\s*\.\s*(random|randomseed)\b", "uses the unseeded global random (use Framework.rng)"),
    (r"\b(love|js|window|document|SDL|pygame|bevy)\s*[.:]", "calls a host"),
    (r"\b(debug|collectgarbage)\b", "reaches into the VM"),
]


@dataclass
class ContractReport:
    game_id: str
    errors: dict[str, list[str]] = field(default_factory=lambda: {c: [] for c in CHECKS})
    outputs: dict[str, dict[str, Any]] = field(default_factory=dict)  # backend -> parsed harness output
    backends: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not any(self.errors.values())

    def lines(self) -> list[str]:
        out = []
        for check in CHECKS:
            if self.errors[check]:
                out.extend(f"[{check}] {e}" for e in self.errors[check])
        return out


def _yaml_error(path: Path, exc: yaml.YAMLError) -> str:
    mark = getattr(exc, "problem_mark", None)
    where = f"{path.name}:{mark.line + 1}" if mark else path.name
    problem = getattr(exc, "problem", None) or str(exc).splitlines()[0]
    return f"{where}: {problem}"


def _read_yaml(path: Path, errors: list[str]) -> Any:
    if not path.exists():
        errors.append(f"{path.name}: file not found")
        return None
    try:
        return yaml.safe_load(path.read_text(encoding="utf-8"))
    except yaml.YAMLError as exc:
        errors.append(_yaml_error(path, exc))
        return None


def _strip_lua(text: str) -> str:
    """Blank out comments and string contents so the host-call scan sees code only."""
    text = re.sub(r"--\[(=*)\[.*?\]\1\]", lambda m: "\n" * m.group(0).count("\n"), text, flags=re.S)
    text = re.sub(r"--[^\n]*", "", text)
    text = re.sub(r"\[(=*)\[.*?\]\1\]", '""', text, flags=re.S)
    text = re.sub(r'"(?:\\.|[^"\\\n])*"', '""', text)
    return re.sub(r"'(?:\\.|[^'\\\n])*'", '""', text)


def scan_host_calls(sources: list[Source]) -> list[str]:
    found = []
    for src in sources:
        for lineno, line in enumerate(_strip_lua(src.text).splitlines(), 1):
            for pattern, why in FORBIDDEN:
                if re.search(pattern, line):
                    found.append(f"{src.name}:{lineno}: {why}")
    return found


def validate_ui(ui: Any) -> list[str]:
    errors = []
    if not isinstance(ui, dict) or not isinstance(ui.get("layouts"), dict) or not ui["layouts"]:
        return ["ui.yaml: needs a non-empty 'layouts' mapping"]
    for lid, layout in ui["layouts"].items():
        if not isinstance(layout, dict) or not isinstance(layout.get("tree"), dict):
            errors.append(f"ui.yaml: layout '{lid}' needs a 'tree'")
            continue
        for key in ("tree", "portrait_tree"):
            tree = layout.get(key)
            if tree is None:
                continue
            ids: list[str] = []
            _collect_ids(tree, ids)
            dup = {i for i in ids if ids.count(i) > 1}
            if dup:
                errors.append(f"ui.yaml: layout '{lid}' {key} repeats ids {sorted(dup)}")
    return errors


def _collect_ids(node: dict, out: list[str]) -> None:
    if node.get("id"):
        out.append(node["id"])
    for child in node.get("children", []) or []:
        _collect_ids(child, out)


def validate_assets(assets: Any) -> list[str]:
    if not isinstance(assets, dict) or not isinstance(assets.get("assets"), list):
        return ["assets.yaml: needs an 'assets' list"]
    errors, seen = [], set()
    for i, a in enumerate(assets["assets"]):
        if not isinstance(a, dict) or not all(isinstance(a.get(k), str) for k in ("id", "kind", "file")):
            errors.append(f"assets.yaml: entry {i + 1} needs string id, kind and file")
            continue
        if a["id"] in seen:
            errors.append(f"assets.yaml: asset id '{a['id']}' appears twice")
        seen.add(a["id"])
    return errors


def validate_replay(replay: Any) -> list[str]:
    if not isinstance(replay, dict) or not isinstance(replay.get("intents"), list) or not replay["intents"]:
        return ["replay.json: needs a non-empty 'intents' list"]
    errors = []
    for i, intent in enumerate(replay["intents"]):
        if not isinstance(intent, dict) or not isinstance(intent.get("type"), str):
            errors.append(f"replay.json: intent {i + 1} needs a string 'type'")
    if not isinstance(replay.get("seed"), (int, float)):
        errors.append("replay.json: needs a numeric 'seed'")
    return errors


def check_view(view: dict, ui: dict, assets: set[str]) -> list[str]:
    """Validate one screen description against ui.yaml at both viewports."""
    layout = (ui.get("layouts") or {}).get(view.get("layout"))
    if layout is None:
        return [f"view uses layout '{view.get('layout')}' which ui.yaml does not define"]
    errors = []
    for vp_name, (w, h) in VIEWPORTS.items():
        tree = layout.get("portrait_tree") if h > w and layout.get("portrait_tree") else layout["tree"]
        bounds = {b.id: b for b in resolve_viewport(tree, w, h)}
        for slot_id, slot in view.get("slots", {}).items():
            b = bounds.get(slot_id)
            if b is None:
                errors.append(f"layout '{view['layout']}' at {vp_name}: slot '{slot_id}' is not in the layout")
            elif b.w < MIN_SLOT_W or b.h < MIN_SLOT_H:
                errors.append(f"layout '{view['layout']}' at {vp_name}: slot '{slot_id}' is {b.w:.0f}x{b.h:.0f}, too small")
            elif b.x < -0.5 or b.y < -0.5 or b.x + b.w > w + 0.5 or b.y + b.h > h + 0.5:
                errors.append(f"layout '{view['layout']}' at {vp_name}: slot '{slot_id}' leaves the screen")
            if slot.get("type") == "image" and slot.get("asset") not in assets:
                errors.append(f"slot '{slot_id}' draws asset '{slot.get('asset')}' which assets.yaml does not list")
    return errors


def _parse(raw: str) -> dict[str, Any]:
    return json.loads(raw)


def check_game(game_id: str, games_dir: Path, backends: list[str] | None = None) -> ContractReport:
    report = ContractReport(game_id=game_id)
    game_dir = games_dir / game_id
    report.backends = list(backends or available_backends())
    loads = report.errors["loads"]

    if not game_dir.is_dir():
        loads.append(f"{game_dir}: game folder not found")
        return report
    data = _read_yaml(game_dir / "data.yaml", loads)
    ui = _read_yaml(game_dir / "ui.yaml", loads)
    systems = _read_yaml(game_dir / "systems.yaml", loads)
    assets = _read_yaml(game_dir / "assets.yaml", loads)
    replay = None
    replay_path = game_dir / "replay.json"
    if not replay_path.exists():
        loads.append("replay.json: file not found")
    else:
        try:
            replay = json.loads(replay_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            loads.append(f"replay.json:{exc.lineno}: {exc.msg}")
    if data is not None:
        try:
            validate_data(data)
        except ValidationError as exc:
            loads.append(f"data.yaml: {exc}")
    if ui is not None:
        loads.extend(validate_ui(ui))
    if systems is not None and (not isinstance(systems, dict) or systems.get("framework") != 1):
        loads.append("systems.yaml: framework games declare 'framework: 1'")
    if assets is not None:
        loads.extend(validate_assets(assets))
    if replay is not None:
        loads.extend(validate_replay(replay))
    if loads:
        return report

    try:
        sources = game_sources(game_dir)
    except FileNotFoundError as exc:
        loads.append(str(exc))
        return report

    report.errors["no_host_calls"].extend(scan_host_calls(sources))

    request = {"seed": replay["seed"], "intents": replay["intents"], "data": data}
    base = framework_sources()
    raws: dict[str, str] = {}
    for backend in report.backends:
        try:
            raws[backend] = run_harness(backend, [*base, *sources], request)
            second = run_harness(backend, [*base, *sources], request)
        except FrameworkLuaError as exc:
            loads.append(f"{backend}: {exc}")
            continue
        if raws[backend] != second:
            report.errors["determinism"].append(f"{backend}: two runs of the replay differ")
        report.outputs[backend] = _parse(raws[backend])
    if not raws:
        return report

    first_backend = next(iter(raws))
    for backend, raw in raws.items():
        if raw != raws[first_backend]:
            report.errors["determinism"].append(f"{backend} output differs from {first_backend}")
    out = report.outputs[first_backend]
    harness_errors = out.get("errors", [])
    loads.extend(harness_errors[:5])
    if len(harness_errors) > 5:
        loads.append(f"... and {len(harness_errors) - 5} more harness errors")
    if loads:
        return report

    save = out["save"]
    for key, why in (
        ("roundtrip", "state after save and load differs from the state that was saved"),
        ("resumed_equal", "playing on from a loaded save differs from playing straight through"),
        ("corrupt_rejected", "a save with changed text was accepted"),
        ("newer_rejected", "a save from a newer version was accepted"),
    ):
        if not save.get(key):
            report.errors["save"].append(why + (f" ({save['error']})" if save.get("error") else ""))

    scenes = out["scenes"]
    report.errors["scenes"].extend(f"transition to missing scene: {u}" for u in scenes.get("unknown", []))
    report.errors["scenes"].extend(f"scene '{s}' cannot be reached from the start" for s in scenes.get("unreachable", []))
    report.errors["scenes"].extend(f"scene '{s}' cannot be left (no path to the start or a final scene)" for s in scenes.get("trapped", []))

    asset_ids = {a["id"] for a in assets["assets"]}
    views = [out["initial_view"]] if out.get("initial_view") else []
    views.extend(f["view"] for f in out.get("frames", []) if f.get("view"))
    seen: set[str] = set()
    for view in views:
        for err in check_view(view, ui, asset_ids):
            if err not in seen:
                seen.add(err)
                report.errors["screens"].append(err)
    return report
