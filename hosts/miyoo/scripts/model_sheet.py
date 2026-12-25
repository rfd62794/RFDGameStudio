# Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
"""Model contact sheet: for every model (a part family) the assembled figure AND each of
its parts, named, in every stance a size uses, for every size. The visual check for
art fixes and the gallery. Models come from the game's data: parts grouped by `pool`
(in file order), one part per slot (the first listed), so a new family appears here
without any change to this script.

    uv run --no-project --with pillow==11.3.0 --with pyyaml python hosts/miyoo/scripts/model_sheet.py OUT
        [--game chimera_scrapyard] [--size s65 ...] [--model Trueflame ...]

Writes OUT/<size>-<model>.png, one per size and model.
"""
import argparse
import json
import sys
from pathlib import Path

import yaml

# contact_sheet (and so Pillow) is imported only where a sheet is drawn, so the data side,
# models(), runs without Pillow.
sys.path.insert(0, str(Path(__file__).resolve().parent))

REPO = Path(__file__).resolve().parents[3]
SPRITES = REPO / "hosts" / "miyoo" / "sprites"


def models(game, repo=REPO):
    """{model name: [part ids in slot order]}, one part per slot."""
    data = yaml.safe_load((repo / "games" / game / "data.yaml").read_text(encoding="utf-8"))
    order = {slot: i for i, slot in enumerate(data["part_slots"])}
    found = {}
    for part in data["parts"]:
        group = found.setdefault(part.get("pool") or "scrap", {})
        group.setdefault(part["slot"], part)
    return {
        name: [p["id"] for p in sorted(group.values(), key=lambda p: order[p["slot"]])]
        for name, group in found.items()
    }


def sheet(size, name, ids, stances):
    import contact_sheet as cs

    cells = []
    for stance in stances:
        cells.append((f"{stance}: {name} (whole)", size.figure(ids, stance)))
        for part in ids:
            cells.append((f"{stance}: {part}", size.figure([part], stance)))
    return cs.grid(cells, len(ids) + 1, f"{name}: whole figure and each part, {size.folder.name}")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path)
    parser.add_argument("--game", default="chimera_scrapyard")
    parser.add_argument("--sprites", type=Path, default=SPRITES)
    parser.add_argument("--size", action="append")
    parser.add_argument("--model", action="append")
    args = parser.parse_args(argv)
    import contact_sheet as cs

    battle = args.sprites / "battle"
    used = json.loads((battle / "used.json").read_text(encoding="utf-8"))
    unknown = [s for s in args.size or [] if s not in used]
    if unknown:
        raise SystemExit(f"unknown size {unknown}; sizes in use: {sorted(used)}")
    args.out.mkdir(parents=True, exist_ok=True)
    count = 0
    all_models = models(args.game)
    for size_id in args.size or [s for s, st in used.items() if st]:
        size = cs.BattleSize(battle / size_id)
        for name, ids in all_models.items():
            if args.model and name not in args.model:
                continue
            sheet(size, name, ids, used[size_id] or list(size.layout["draw_order"])).convert("RGB").save(
                args.out / f"{size_id}-{name}.png")
            count += 1
    print(f"{count} model sheets in {args.out}")


if __name__ == "__main__":
    main()
