"""Policy check for docs/assets/third-party.yaml (ADR-026)."""
from __future__ import annotations

import datetime
import re
from pathlib import Path

import yaml

MANIFEST = Path(__file__).parent.parent / "docs" / "assets" / "third-party.yaml"
ALLOWED = ("CC0-1.0", "MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC", "Unlicense", "0BSD", "Zlib",
           "CC-BY-4.0", "CC-BY-3.0")
NEEDS_CREDIT = ("CC-BY-4.0", "CC-BY-3.0")
REQUIRED = ("path", "source_url", "licence", "version", "changes", "date_added")


class _UniqueKeyLoader(yaml.SafeLoader):
    """SafeLoader that rejects duplicate mapping keys instead of silently overwriting."""


def _construct(loader, node, deep=False):
    seen = set()
    for k, _ in node.value:
        key = loader.construct_object(k, deep=True)
        if key in seen:
            raise yaml.constructor.ConstructorError(None, None, f"duplicate key {key!r}", k.start_mark)
        seen.add(key)
    return yaml.SafeLoader.construct_mapping(loader, node, deep)


_UniqueKeyLoader.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, _construct)


def load_manifest(text: str):
    return yaml.load(text, Loader=_UniqueKeyLoader)  # noqa: S506 - SafeLoader subclass


def _present(v) -> bool:
    return v is not None and bool(str(v).strip())


def validate(doc) -> list[str]:
    """Return a list of problems; empty means the manifest complies. Licence is an ALLOWLIST of exact SPDX ids."""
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
        for f in REQUIRED:
            if not _present(e.get(f)):
                problems.append(f"{name}: missing {f}")
        url = str(e.get("source_url") or "").strip()
        if url and not re.match(r"^https://\S+$", url):
            problems.append(f"{name}: source_url must be an https URL")
        d = e.get("date_added")
        if _present(d) and not (isinstance(d, datetime.date) or re.match(r"^\d{4}-\d{2}-\d{2}$", str(d).strip())):
            problems.append(f"{name}: date_added must be YYYY-MM-DD")
        lic = str(e.get("licence") or "").strip()
        if lic and lic not in ALLOWED:
            problems.append(f"{name}: licence {lic!r} is not an allowed SPDX id (allowed: {', '.join(ALLOWED)})")
        elif lic in NEEDS_CREDIT and not str(e.get("credit") or "").strip():
            problems.append(f"{name}: {lic} needs a recorded credit")
    return problems


GOOD = {"path": "a.glb", "source_url": "https://x.example/p", "licence": "CC0-1.0",
        "version": "1", "changes": "none", "credit": "X", "date_added": "2026-11-29"}


def _v(**kw):
    return validate({"assets": [{**GOOD, **kw}]})


def test_repo_manifest_complies() -> None:
    assert validate(load_manifest(MANIFEST.read_text(encoding="utf-8"))) == []


def test_empty_manifest_passes() -> None:
    assert validate({"assets": []}) == []
    assert validate(None) == []


def test_every_allowed_licence_passes() -> None:
    for lic in ALLOWED:
        assert _v(licence=lic) == [], lic


def test_missing_required_fields_fail() -> None:
    for f in REQUIRED:
        assert validate({"assets": [{k: v for k, v in GOOD.items() if k != f}]}), f
        assert _v(**{f: ""}), f
    assert _v(changes="none") == []


def test_missing_or_unknown_licence_fails() -> None:
    for lic in (None, "", "unknown"):
        assert _v(licence=lic), lic


def test_non_allowlisted_licences_fail() -> None:
    bad = ("CC BY-SA 4.0", "CC BY 4.0", "CC0 1.0", "Proprietary", "CC BY-NC 4.0", "GPL-3.0-only", "AGPL-3.0-or-later",
           "LGPL-2.1", "CC-BY-SA-4.0", "CC-BY-NC-4.0", "CC-BY-NC-SA-3.0", "CC-BY-ND-4.0", "CC-BY-ND-3.0",
           "MIT OR GPL-2.0", "GPL-compatible", "mit", "cc0-1.0", "CC-BY-2.0")
    for lic in bad:
        probs = _v(licence=lic)
        assert probs and "CC0-1.0" in probs[0], lic


def test_cc_by_requires_credit() -> None:
    for lic in NEEDS_CREDIT:
        assert _v(licence=lic, credit="")
        assert _v(licence=lic, credit=None)
        assert _v(licence=lic, credit="X") == []


def test_source_url_must_be_https() -> None:
    for u in ("http://x.example/p", "x.example/p", "ftp://x/p", "https://"):
        assert _v(source_url=u), u


def test_date_added_format() -> None:
    for d in ("2026-1-5", "29/11/2026", "yesterday"):
        assert _v(date_added=d), d
    assert _v(date_added=datetime.date(2026, 11, 29)) == []
    assert validate(load_manifest("assets:\n- {path: a, source_url: 'https://x/p', licence: MIT, version: 1, changes: none, date_added: 2026-11-29}\n")) == []


def test_duplicate_keys_rejected() -> None:
    dup = "assets:\n- path: a\n  licence: MIT\n  licence: GPL-3.0-only\n"
    try:
        load_manifest(dup)
    except yaml.YAMLError:
        return
    raise AssertionError("duplicate key was accepted")
