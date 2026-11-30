"""YAML to TypeScript: regenerate the shared sfx event tables from data.

Reads every ``studio/music/sfx/*.yaml`` file, validates it against the sfx schema
(:mod:`studio.music.sfx`), and writes ``ts/src/engine/shared/sfx/events.generated.ts``
with one exported table per file: ``shared.yaml`` becomes ``BUILTIN_SFX_EVENTS``, any
other ``<name>.yaml`` becomes ``<NAME>_SFX_EVENTS``.

``uv run python -m studio.music.sfx_ts`` rewrites the file; ``--check`` verifies the
committed file matches the YAML and exits 1 on drift without writing.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Any

import yaml

from studio.music import sfx
from studio.music.sfx import SfxError

ROOT = Path(__file__).resolve().parents[2]
SFX_DIR = ROOT / "studio" / "music" / "sfx"
GENERATED = ROOT / "ts" / "src" / "engine" / "shared" / "sfx" / "events.generated.ts"

HEADER = """\
/**
 * GENERATED FILE — do not edit by hand.
 *
 * Sound event data lives in studio/music/sfx/*.yaml; regenerate with
 * `uv run python -m studio.music.sfx_ts` (`--check` verifies instead).
 */
import type { SfxEventDef } from './types';"""

# TS literal field order, matching the note shapes in types.ts.
FIELD_ORDER = ("kind", "type", "from", "to", "at", "dur", "vol", "attack",
               "filterType", "filterFreq", "filterQ")


def table_name(stem: str) -> str:
    return "BUILTIN_SFX_EVENTS" if stem == "shared" else f"{stem.upper()}_SFX_EVENTS"


def _value(value: Any) -> str:
    if isinstance(value, str):
        return f"'{value}'"
    return repr(value)


def _literal(note: dict[str, Any]) -> str:
    parts = [f"{key}: {_value(note[key])}" for key in FIELD_ORDER if key in note]
    return "{ " + ", ".join(parts) + " }"


def _table(path: Path) -> str:
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    sfx.parse(data)
    docs = data.get("docs") or {}
    lines = [f"export const {table_name(path.stem)}: Record<string, SfxEventDef> = {{"]
    for name, notes in data["events"].items():
        if name in docs:
            lines.append(f"  /** {docs[name]} */")
        lines.append(f"  {name}: [")
        for note in notes:
            lines.append(f"    {_literal(note)},")
        lines.append("  ],")
    lines.append("};")
    return "\n".join(lines)


def render() -> str:
    """The full generated file: header plus one table per sfx YAML, shared first."""
    sources = sorted(SFX_DIR.glob("*.yaml"), key=lambda p: (p.stem != "shared", p.stem))
    if not sources:
        raise SfxError(f"no sfx yaml files under {SFX_DIR}")
    return "\n\n".join([HEADER, *(_table(path) for path in sources)]) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="studio.music.sfx_ts",
        description="Regenerate ts/src/engine/shared/sfx/events.generated.ts from YAML.",
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="verify the committed file matches the YAML; write nothing, exit 1 on drift",
    )
    args = parser.parse_args(argv)
    try:
        text = render()
        if args.check:
            current = GENERATED.read_text(encoding="utf-8") if GENERATED.exists() else ""
            if current != text:
                print(
                    f"error: {GENERATED.name} is out of date — "
                    "run `uv run python -m studio.music.sfx_ts`",
                    file=sys.stderr,
                )
                return 1
            print(f"{GENERATED.name}: up to date")
            return 0
        GENERATED.write_text(text, encoding="utf-8", newline="\n")
        print(f"{GENERATED.name}: regenerated from {len(list(SFX_DIR.glob('*.yaml')))} yaml files")
    except (OSError, SfxError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
