# Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
"""Stable seeded sampling for Chimera Scrapyard balance reports."""

from __future__ import annotations

import hashlib

SAMPLE_SEED = 1


def _sample_key(ids: tuple, seed: int) -> bytes:
    return hashlib.sha256(repr((seed, ids)).encode("utf-8")).digest()


def seeded_build_sample(
    builds: list[dict],
    sample_size: int,
    seed: int = SAMPLE_SEED,
    required_ids=(),
) -> list[dict]:
    """Return a stable pseudo-random subset in enumeration order.

    The default seed is fixed so the report seed still changes only the fight
    sample, keeping formula scores comparable across report seeds. Builds named
    in required_ids are preferred because the report's full-set comparisons
    need those anchors.
    """
    if sample_size < 1:
        raise ValueError("build_sample must be at least 1")
    if sample_size >= len(builds):
        return list(builds)

    positions = {}
    by_ids = {}
    for pos, build in enumerate(builds):
        positions[build["ids"]] = pos
        by_ids[build["ids"]] = build

    pinned_ids = list(dict.fromkeys(required_ids))
    pinned = [by_ids[ids] for ids in pinned_ids if ids in by_ids]
    if len(pinned) >= sample_size:
        ranked = sorted(pinned, key=lambda b: _sample_key(b["ids"], seed))
        chosen = ranked[:sample_size]
    else:
        pinned_set = {b["ids"] for b in pinned}
        rest = [b for b in builds if b["ids"] not in pinned_set]
        ranked = sorted(rest, key=lambda b: _sample_key(b["ids"], seed))
        chosen = pinned + ranked[:sample_size - len(pinned)]
    return sorted(chosen, key=lambda b: positions[b["ids"]])
