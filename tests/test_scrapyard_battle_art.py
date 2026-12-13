"""test_scrapyard_battle_art.py: the wide battle view art. Every registered part
in every stance at three sizes, the scene pictures, the list of stances the game
uses, and the pixel, byte and disk budgets. Reads the committed files only (a PNG
header gives a picture's size, so no imaging library is needed)."""

import json
import struct
from itertools import product
from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).parent.parent
BATTLE = ROOT / "hosts" / "miyoo" / "sprites" / "battle"
# Every part either game can field: the 12 Chimera Wilds parts and the 18 Scrapyard brand parts.
DATA = yaml.safe_load((ROOT / "games" / "chimera_scrapyard" / "data.yaml").read_text(encoding="utf-8"))
PART_IDS = sorted(p["id"] for p in DATA["parts"])
STANCES = ["guard", "jab", "cross", "kick", "ram", "duck", "hit", "struck", "down", "triumph"]
SIZES = {"s65": (312, 234, (156, 222)), "s75": (360, 270, (180, 257)), "s100": (480, 360, (240, 342))}
USED = {
    "s65": ["guard", "jab", "cross", "kick", "ram", "duck", "hit", "down", "triumph"],
    "s75": ["guard", "jab", "cross", "kick", "ram", "struck"],
    "s100": [],
}
SCENE = ["backdrop-pit", "backdrop-wide", "burst-glance", "burst-hit", "foreground-a"]
STARTER = ["head_basic", "chest_basic", "arm_basic", "arm_pile", "leg_basic", "leg_sprint"]
OTHER = ["head_iron", "chest_light", "arm_basic", "arm_pile", "leg_basic", "leg_sprint"]
MIB = 1024 * 1024


def _json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def _size(path):
    """Width and height from a PNG header."""
    head = path.read_bytes()[:24]
    assert head[:8] == b"\x89PNG\r\n\x1a\n", path
    return struct.unpack(">II", head[16:24])


def _layout(size):
    return _json(BATTLE / size / "layout.json")


def _area(size, ids, stance):
    layout = _layout(size)
    total = 0
    for part in ids:
        width, height = _size(BATTLE / size / layout["parts"][part]["views"]["front"][stance]["file"])
        total += width * height
    return total


def test_every_part_has_every_stance_at_every_size():
    assert len(PART_IDS) == 30
    for size, (width, height, origin) in SIZES.items():
        layout = _layout(size)
        assert layout["canvas"] == {"width": width, "height": height}, size
        assert layout["origin"] == list(origin), size
        assert sorted(layout["parts"]) == PART_IDS, size
        assert sorted(layout["draw_order"]) == sorted(STANCES), size
        assert sorted(layout["shadow"]) == sorted(STANCES), size
        for stance in STANCES:
            assert len(layout["draw_order"][stance]) == 6, (size, stance)
            shadow = layout["shadow"][stance]
            assert (BATTLE / size / shadow["file"]).is_file(), (size, stance)
        for part, entry in layout["parts"].items():
            layers = entry["views"]["front"]
            assert sorted(layers) == sorted(STANCES), (size, part)
            for stance, layer in layers.items():
                where = (size, part, stance)
                assert (BATTLE / size / layer["file"]).is_file(), where
                assert layer["provenance"] == {"method": "code", "ai_image_model": False}, where
                assert "middle" in layer["anchors"], where
                if entry["slot"].endswith("arm"):
                    assert "hand" in layer["anchors"], where
                if entry["slot"].endswith("leg"):
                    assert "foot" in layer["anchors"], where


def test_scene_files_are_listed_with_code_provenance():
    layers = _json(BATTLE / "scene" / "layout.json")["layers"]
    assert sorted(layers) == SCENE
    for name, layer in layers.items():
        assert layer["file"] == f"{name}.png"
        assert (BATTLE / "scene" / layer["file"]).is_file(), name
        assert layer["provenance"] == {"method": "code", "ai_image_model": False}, name
        if name.startswith("burst"):
            width, height = _size(BATTLE / "scene" / layer["file"])
            ox, oy = layer["origin"]
            assert 0 <= ox < width and 0 <= oy < height, name
            assert width <= 210 and height <= 210 and width * height <= 45000, name
        else:
            assert "origin" not in layer, name
    for name in ("backdrop-wide", "backdrop-pit"):
        assert _size(BATTLE / "scene" / f"{name}.png") == (640, 480), name
        assert (layers[name]["x"], layers[name]["y"]) == (0, 0), name


def test_used_stances_are_listed_and_generated():
    used = _json(BATTLE / "used.json")
    assert used == USED
    for size, stances in used.items():
        layout = _layout(size)
        assert len(stances) == len(set(stances))
        for stance in stances:
            assert stance in STANCES
            assert stance in layout["shadow"], (size, stance)
            for part in layout["parts"].values():
                assert stance in part["views"]["front"], (size, stance)


def _packaged():
    """The files `build.ps1 -Package` copies from battle/."""
    files = {BATTLE / "used.json"} | {p for p in (BATTLE / "scene").iterdir() if p.is_file()}
    for size, stances in _json(BATTLE / "used.json").items():
        if not stances:
            continue
        layout = _layout(size)
        files.add(BATTLE / size / "layout.json")
        for stance in stances:
            files.add(BATTLE / size / layout["shadow"][stance]["file"])
            for part in layout["parts"].values():
                files.add(BATTLE / size / part["views"]["front"][stance]["file"])
    return files


def test_package_set_is_exactly_the_three_groups():
    expected = {BATTLE / "used.json"}
    for group in ("s65", "s75"):
        expected.add(BATTLE / group / "layout.json")
    packaged = _packaged()
    assert expected <= packaged
    assert not any("s100" in p.parts for p in packaged)
    assert not any(
        stance not in USED[p.parent.name] and p.stem.endswith(f"-{stance}")
        for p in packaged
        if p.parent.name in USED
        for stance in STANCES
    )
    # One layer per part and shadow for each used stance, plus the layouts.
    count = 1 + 2 + sum(len(s) * (len(PART_IDS) + 1) for s in USED.values()) + len(SCENE) + 1
    assert len(packaged) == count


def test_sprite_budgets():
    # Two figures at s65, worst pair of used stances.
    worst55 = max(
        _area("s65", STARTER, a) + _area("s65", OTHER, b)
        for a, b in product(USED["s65"], repeat=2)
    )
    assert worst55 <= 70_000, worst55
    guard = _area("s75", STARTER, "guard") + _area("s75", OTHER, "guard")
    assert guard <= 110_000, guard
    attacks = [s for s in USED["s75"] if s not in ("guard", "struck")]
    worst75 = max(
        _area("s75", STARTER, a) + _area("s75", OTHER, "struck") for a in attacks
    )
    worst75 = max(
        worst75, max(_area("s75", STARTER, "struck") + _area("s75", OTHER, a) for a in attacks)
    )
    assert worst75 <= 120_000, worst75

    def decoded(size, stances):
        layout = _layout(size)
        return sum(
            _size(BATTLE / size / part["views"]["front"][stance]["file"])[0]
            * _size(BATTLE / size / part["views"]["front"][stance]["file"])[1]
            * 4
            for part in layout["parts"].values()
            for stance in stances
        )

    # The host decodes only the parts the two fighters wear (battle_art.rs), so
    # the memory budget is two worst-case loadouts: per slot, the part whose
    # used stances at both packaged sizes cost the most. With the 18 brand parts
    # added (owner playtest, 2026-12-03) the whole catalogue no longer fits
    # 4.5 MiB, and it never has to.
    def worn(size, part):
        entry = _layout(size)["parts"][part]["views"]["front"]
        return sum(_size(BATTLE / size / entry[s]["file"])[0] * _size(BATTLE / size / entry[s]["file"])[1] * 4
                   for s in USED[size])

    slots = {}
    for part, entry in _layout("s65")["parts"].items():
        slots.setdefault(entry["slot"], []).append(worn("s65", part) + worn("s75", part))
    used_bytes = 2 * sum(max(costs) for costs in slots.values())
    assert used_bytes <= 4.5 * MIB, used_bytes
    # Every part in every stance at every size: a repository bound, never decoded at once.
    every = sum(decoded(size, STANCES) for size in SIZES)
    assert every <= 28 * MIB, every
    disk = sum(p.stat().st_size for p in _packaged())
    assert disk <= 5_000_000, disk


def _fieldable_parts():
    """Every part id either Miyoo game can put on a fighter: the player's parts
    and the foe tables of Chimera Scrapyard, and the parts of Chimera Wilds."""
    ids = set()
    for game in ("chimera_scrapyard", "chimera_wilds"):
        data = yaml.safe_load((ROOT / "games" / game / "data.yaml").read_text(encoding="utf-8"))
        ids |= {p["id"] for p in data.get("parts", [])}
        foe = data.get("foe_parts") or {}
        ids |= set(foe if isinstance(foe, dict) else [])
    return sorted(ids)


def test_every_fieldable_part_has_a_pose_at_every_used_size():
    # The owner's Miyoo playtest (2026-12-03): the brand parts had no battle art at
    # s55/s75, so fighters wearing them drew with missing limbs. This fails for
    # any part a game can field that lacks a layer for a stance a screen uses.
    missing = []
    for size, stances in _json(BATTLE / "used.json").items():
        if not stances:
            continue
        parts = _layout(size)["parts"]
        for part in _fieldable_parts():
            views = parts.get(part, {}).get("views", {}).get("front", {})
            for stance in stances:
                layer = views.get(stance)
                if layer is None or not (BATTLE / size / layer["file"]).is_file():
                    missing.append(f"{size}/{part}-{stance}")
    assert not missing, missing
