# Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
"""Pose and part coverage check for the Miyoo battle art, driven by data.

Fails (exit 1) when a part a game can field has no battle layer for a stance a
packaged size uses, or a layer's file is missing. Games and sizes come from the
data, not from this script: a game is one of NATIVE_GAMES (the games the Miyoo host
plays; pass --game to name others), its parts read from its data.yaml, a size is every entry of battle/used.json with stances.

    uv run --no-project --with pyyaml python hosts/miyoo/scripts/sprite_coverage.py
        [--game NAME ...] [--battle DIR]
"""
import argparse
import json
import sys
from pathlib import Path

import yaml

REPO = Path(__file__).resolve().parents[3]
BATTLE = REPO / "hosts" / "miyoo" / "sprites" / "battle"
NATIVE_GAMES = ("chimera_scrapyard", "chimera_wilds")


def fieldable(game, repo=REPO):
    """Every part id the game can put on a fighter: its parts and its foe tables."""
    data = yaml.safe_load((repo / "games" / game / "data.yaml").read_text(encoding="utf-8"))
    ids = {p["id"] for p in data.get("parts", [])}
    foe = data.get("foe_parts") or {}
    return ids | set(foe if isinstance(foe, dict) else [])


def missing(games=NATIVE_GAMES, battle=BATTLE, repo=REPO):
    """`size/part-stance` for every layer a screen could ask for and not find."""
    used = json.loads((battle / "used.json").read_text(encoding="utf-8"))
    wanted = sorted(set().union(*(fieldable(g, repo) for g in games)))
    out = []
    for size, stances in used.items():
        if not stances:
            continue
        parts = json.loads((battle / size / "layout.json").read_text(encoding="utf-8"))["parts"]
        for part in wanted:
            views = parts.get(part, {}).get("views", {}).get("front", {})
            for stance in stances:
                layer = views.get(stance)
                if layer is None or not (battle / size / layer["file"]).is_file():
                    out.append(f"{size}/{part}-{stance}")
    return out


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game", action="append")
    parser.add_argument("--battle", type=Path, default=BATTLE)
    args = parser.parse_args(argv)
    games = tuple(args.game or NATIVE_GAMES)
    gaps = missing(games, args.battle)
    if gaps:
        print(f"{len(gaps)} battle layers missing, e.g. {', '.join(gaps[:5])}", file=sys.stderr)
        return 1
    print(f"battle art covers every part of {', '.join(games)} at every used size and stance")
    return 0


if __name__ == "__main__":
    sys.exit(main())
