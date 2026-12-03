"""The battle host draws a stand-in for any part with no battle picture.

The stand-in takes its colours from a table in `hosts/core/src/battle_fallback.rs`;
that table must stay equal to the brand palettes the art is drawn from.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
RUST = ROOT / "hosts" / "core" / "src" / "battle_fallback.rs"
PALETTES = ROOT / "ts" / "tools" / "miyoo-art" / "palettes.ts"
DATA = ROOT / "games" / "chimera_scrapyard" / "data.yaml"
BATTLE = ROOT / "hosts" / "miyoo" / "sprites" / "battle"
SLOTS = {"head", "chest", "left_arm", "right_arm", "left_leg", "right_leg"}


def _rust_palettes() -> dict[str, dict[str, str]]:
    found = {}
    for name, body in re.findall(r'\("(\w+)", Palette \{([^}]*)\}\)', RUST.read_text(encoding="utf-8")):
        found[name] = dict(re.findall(r"(\w+): hex\(0x([0-9a-f]{6})\)", body))
    return found


def _ts_palettes() -> dict[str, dict[str, str]]:
    text = PALETTES.read_text(encoding="utf-8")
    block = text.split("export const BRANDS", 1)[1]
    found = {}
    for name, body in re.findall(r"(\w+): \{([^}]*)\},", block):
        found[name] = dict(re.findall(r"(\w+): '#([0-9a-f]{6})'", body))
    return found


def test_the_stand_in_palettes_equal_the_art_palettes():
    rust, art = _rust_palettes(), _ts_palettes()
    assert set(art) == {"Trueflame", "Icevault", "Quicksilver", "Prismworks", "Mirefaith", "Tidalcapital"}
    assert rust == art


def test_every_part_without_a_battle_picture_is_a_brand_slot_with_a_stand_in():
    parts = [part["id"] for part in yaml.safe_load(DATA.read_text(encoding="utf-8"))["parts"]]
    assert len(parts) == 30
    drawn = set(json.loads((BATTLE / "s55" / "layout.json").read_text(encoding="utf-8"))["parts"])
    missing = [part for part in parts if part not in drawn]
    assert len(missing) == 18
    palettes = _rust_palettes()
    for part in missing:
        brand, _, slot = part.partition("_")
        assert brand in palettes and slot in SLOTS, part
