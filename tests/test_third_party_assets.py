"""Policy check for docs/assets/third-party.yaml (ADR-026)."""
from __future__ import annotations

import fnmatch
from pathlib import Path

import yaml

MANIFEST = Path(__file__).parent.parent / "docs" / "assets" / "third-party.yaml"
DISALLOWED = ("GPL*", "AGPL*", "LGPL*", "*-SA-*", "*-NC-*", "*-SA", "*-NC", "*GPL*")
UNKNOWN = {"", "unknown", "none", "noassertion", "see-licence", "custom"}


def validate(doc) -> list[str]:
    """Return a list of problems; empty means the manifest complies."""
    if doc is None:
        return []
    if not isinstance(doc, dict) or not isinstance(doc.get("assets", []), list):
        return ["manifest must be a mapping with an 'assets' list"]
    problems = []
    for i, e in enumerate(doc.get("assets") or []):
        name = (e or {}).get("path", f"#{i}") if isinstance(e, dict) else f"#{i}"
        if not isinstance(e, dict):
            problems.append(f"{name}: entry is not a mapping")
            continue
        if not str(e.get("source_url") or "").strip():
            problems.append(f"{name}: missing source_url")
        lic = str(e.get("licence") or "").strip()
        if lic.lower() in UNKNOWN:
            problems.append(f"{name}: missing or unknown licence")
        elif any(fnmatch.fnmatchcase(lic.upper(), p) for p in DISALLOWED):
            problems.append(f"{name}: disallowed licence {lic}")
        elif lic.upper().startswith("CC-BY") and not str(e.get("credit") or "").strip():
            problems.append(f"{name}: CC-BY needs a recorded credit")
    return problems


GOOD = {"path": "a.glb", "source_url": "https://x.example/p", "licence": "CC0-1.0",
        "version": "1", "changes": "none", "credit": "X", "date_added": "2026-11-29"}


def test_repo_manifest_complies() -> None:
    assert validate(yaml.safe_load(MANIFEST.read_text(encoding="utf-8"))) == []


def test_empty_manifest_passes() -> None:
    assert validate({"assets": []}) == []
    assert validate(None) == []


def test_good_entries_pass() -> None:
    assert validate({"assets": [GOOD, {**GOOD, "licence": "MIT"}, {**GOOD, "licence": "CC-BY-4.0"}]}) == []


def test_missing_source_url_fails() -> None:
    assert validate({"assets": [{**GOOD, "source_url": ""}]})
    assert validate({"assets": [{k: v for k, v in GOOD.items() if k != "source_url"}]})


def test_missing_or_unknown_licence_fails() -> None:
    for lic in (None, "", "unknown"):
        assert validate({"assets": [{**GOOD, "licence": lic}]}), lic


def test_disallowed_licences_fail() -> None:
    for lic in ("GPL-3.0-only", "AGPL-3.0-or-later", "LGPL-2.1", "CC-BY-SA-4.0", "CC-BY-NC-4.0", "CC-BY-NC-SA-3.0"):
        assert validate({"assets": [{**GOOD, "licence": lic}]}), lic


def test_cc_by_requires_credit() -> None:
    assert validate({"assets": [{**GOOD, "licence": "CC-BY-4.0", "credit": ""}]})
