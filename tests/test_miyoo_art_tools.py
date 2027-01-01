# Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
"""The reusable Miyoo art tools: the size data is the one setting, the coverage check
and the model sheet are driven by game data."""
import importlib.util
import json
import re
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).parent.parent
SCRIPTS = ROOT / "hosts" / "miyoo" / "scripts"
SIZES = json.loads((ROOT / "ts" / "tools" / "miyoo-art" / "battle-sizes.json").read_text(encoding="utf-8"))
BATTLE = ROOT / "hosts" / "miyoo" / "sprites" / "battle"


def _load(name):
    sys.path.insert(0, str(SCRIPTS))
    spec = importlib.util.spec_from_file_location(name, SCRIPTS / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _const(name):
    text = (ROOT / "hosts" / "core" / "src" / "battle_art.rs").read_text(encoding="utf-8")
    return re.search(rf'pub const {name}: &str = "(\w+)";', text).group(1)


def test_the_host_draws_the_sizes_the_data_names():
    assert _const("WIDE") == SIZES["wide"]
    assert _const("NEAR") == SIZES["near"]
    assert SIZES["wide"] in SIZES["sizes"] and SIZES["near"] in SIZES["sizes"]


def test_the_packaged_stances_and_canvases_are_the_data():
    used = json.loads((BATTLE / "used.json").read_text(encoding="utf-8"))
    assert used == {k: v["stances"] for k, v in SIZES["sizes"].items()}
    design = SIZES["design"]
    for size, entry in SIZES["sizes"].items():
        layout = json.loads((BATTLE / size / "layout.json").read_text(encoding="utf-8"))
        assert layout["canvas"] == {
            "width": round(design["width"] * entry["scale"]),
            "height": round(design["height"] * entry["scale"]),
        }, size


def test_the_coverage_tool_passes_on_the_committed_art_and_names_a_gap(tmp_path):
    tool = _load("sprite_coverage")
    assert tool.missing() == []
    assert tool.main([]) == 0
    # A copy of the battle tree with one layer removed is reported by name.
    import shutil
    copy = tmp_path / "battle"
    shutil.copytree(BATTLE, copy, ignore=shutil.ignore_patterns("s100", "scene"))
    (copy / "s100").mkdir()
    layout = json.loads((copy / "s65" / "layout.json").read_text(encoding="utf-8"))
    gone = layout["parts"]["Icevault_head"]["views"]["front"]["jab"]["file"]
    (copy / "s65" / gone).unlink()
    assert tool.missing(battle=copy) == ["s65/Icevault_head-jab"]
    assert tool.main(["--battle", str(copy)]) == 1


def test_models_come_from_the_data_one_part_per_slot():
    sheet = _load("model_sheet")
    found = sheet.models("chimera_scrapyard")
    assert {"scrap", "Trueflame", "Icevault", "Quicksilver"} <= set(found)
    assert found["Trueflame"] == [f"Trueflame_{s}" for s in
                                  ("head", "chest", "left_arm", "right_arm", "left_leg", "right_leg")]
    for name, ids in found.items():
        assert len(ids) == len(set(ids)), name


def test_a_model_sheet_is_written_for_every_size_and_model(tmp_path):
    pytest.importorskip("PIL")
    sheet = _load("model_sheet")
    sheet.main([str(tmp_path), "--model", "Quicksilver"])
    names = sorted(p.name for p in tmp_path.iterdir())
    assert names == ["s65-Quicksilver.png", "s75-Quicksilver.png"]


def test_a_model_sheet_for_an_unknown_size_says_which_sizes_exist(tmp_path):
    pytest.importorskip("PIL")
    sheet = _load("model_sheet")
    with pytest.raises(SystemExit, match="unknown size.*s65"):
        sheet.main([str(tmp_path), "--size", "s999"])
