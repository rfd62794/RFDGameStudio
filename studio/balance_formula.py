"""balance_formula.py — pure scoring for the Chimera Scrapyard balance tool.

No files, no clock, no Lua: every function here is a pure function of its
arguments. Loading, Lua fights, sampling and the report live in
studio/balance_check.py.

BONUS holds every tunable threshold in one place so the owner can retune the
model without touching code; balance_check prints these values in the report.
"""

from __future__ import annotations

import math
from statistics import median

BONUS = {
    # link: parts sharing a `material` tag, at most +5%
    "link_max": 0.05,
    # set: parts of one `brand` at thresholds 2/4/6, at most +15%
    "set_max": 0.15,
    "set_thresholds": (2, 4, 6),
    # link and set bonuses together never above +20%
    "combined_max": 0.20,
    # "too strong": score above this multiple of the median of the top 1%
    "too_strong_ratio": 1.15,
    "top_fraction": 0.01,
    # "rivals": a full set scores between these fractions of the best mixed build
    "rivals_low": 0.95,
    "rivals_high": 1.00,
    # fights are expected to run toward about this many turns; reported, never enforced
    "turn_target": 10.0,
    "turn_band": (8, 12),
}


def strength(avg_damage_per_turn: float, effective_toughness: float) -> float:
    """sqrt(avg damage per turn * effective toughness)."""
    return math.sqrt(max(avg_damage_per_turn, 0.0) * max(effective_toughness, 0.0))


def _groups(parts: list[dict], key: str) -> dict:
    groups: dict = {}
    for p in parts:
        tag = p.get(key)
        if tag:
            groups[tag] = groups.get(tag, 0) + 1
    return groups


def link_bonus(parts: list[dict], cfg: dict = BONUS) -> float:
    """Parts sharing a `material` tag: up to link_max, scaled by extra parts.

    Each part beyond the first in a material group adds an even share of
    link_max across the whole build; a full six-of-a-kind reaches the cap.
    """
    groups = _groups(parts, "material")
    extra = sum(k - 1 for k in groups.values())
    span = max(1, len(parts) - 1)
    return cfg["link_max"] * min(extra, span) / span


def set_bonus(parts: list[dict], cfg: dict = BONUS) -> float:
    """Parts of one `brand`: each reached threshold adds an even share of set_max.

    With thresholds (2, 4, 6): two parts give a third of set_max, four give two
    thirds, six give all of it. Multiple brands sum, capped at set_max.
    """
    groups = _groups(parts, "brand")
    thresholds = cfg["set_thresholds"]
    total = 0.0
    for count in groups.values():
        tiers = sum(1 for t in thresholds if count >= t)
        total += cfg["set_max"] * tiers / len(thresholds)
    return min(total, cfg["set_max"])


def bonus_multiplier(parts: list[dict], cfg: dict = BONUS) -> float:
    """1 + min(link + set, combined_max). Parts without brand/material give 1.0."""
    return 1.0 + min(link_bonus(parts, cfg) + set_bonus(parts, cfg), cfg["combined_max"])


def score_build(
    avg_damage_per_turn: float,
    effective_toughness: float,
    parts: list[dict],
    cfg: dict = BONUS,
) -> float:
    return strength(avg_damage_per_turn, effective_toughness) * bonus_multiplier(parts, cfg)


def rankdata(values: list[float]) -> list[float]:
    """Competition ranks with ties averaged, 1-based, deterministic."""
    order = sorted(range(len(values)), key=lambda i: (values[i], i))
    ranks = [0.0] * len(values)
    i = 0
    while i < len(values):
        j = i
        while j + 1 < len(values) and values[j + 1] == values[i]:
            j += 1
        r = (i + j) / 2.0 + 1.0
        for k in range(i, j + 1):
            ranks[order[k]] = r
        i = j + 1
    return ranks


def spearman(xs: list[float], ys: list[float]) -> float | None:
    """Spearman rank correlation; None when either side has zero variance."""
    if len(xs) != len(ys) or len(xs) < 2:
        return None
    rx, ry = rankdata(xs), rankdata(ys)
    n = len(xs)
    mx, my = sum(rx) / n, sum(ry) / n
    cov = sum((a - mx) * (b - my) for a, b in zip(rx, ry))
    vx = sum((a - mx) ** 2 for a in rx)
    vy = sum((b - my) ** 2 for b in ry)
    if vx <= 0 or vy <= 0:
        return None
    return cov / math.sqrt(vx * vy)


def too_strong_cutoff(scores: list[float], cfg: dict = BONUS) -> tuple[float, int]:
    """(cutoff, k): scores above cutoff are "too strong".

    cutoff = too_strong_ratio * median of the top top_fraction of scores.
    """
    ordered = sorted(scores, reverse=True)
    k = max(1, math.ceil(len(ordered) * cfg["top_fraction"]))
    return cfg["too_strong_ratio"] * median(ordered[:k]), k


def set_verdict(ratio: float | None, cfg: dict = BONUS) -> str:
    """PASS when the full-set ratio sits in [rivals_low, rivals_high]."""
    if ratio is None:
        return "FAIL"
    return "PASS" if cfg["rivals_low"] <= ratio <= cfg["rivals_high"] else "FAIL"


def rung_strengths(sorted_scores: list[float], size: int) -> list[float]:
    """Evenly spaced bucket medians of sorted foe scores, one per rung."""
    m = len(sorted_scores)
    if m == 0 or size <= 0:
        return []
    return [sorted_scores[min(m - 1, (2 * i + 1) * m // (2 * size))] for i in range(size)]


def ladder_warnings(expected_sizes: dict, ladders: dict) -> list[str]:
    """Warn when a ladder is not exactly its expected rung count or strength
    does not rise rung to rung. Sorted by ladder name for stable output."""
    warnings = []
    for name in sorted(expected_sizes):
        want = expected_sizes[name]
        strengths = list(ladders.get(name, []))
        if len(strengths) != want:
            warnings.append(f"{name}: {len(strengths)} rungs, expected {want}")
        for a, b in zip(strengths, strengths[1:]):
            if b <= a:
                warnings.append(
                    f"{name}: foe strength does not rise rung to rung ({a:.4g} then {b:.4g})"
                )
                break
    return warnings


def turn_summary(turns: list[int], cfg: dict = BONUS) -> dict:
    """Mean, median and share of fights inside the target band. Reported only."""
    ts = sorted(turns)
    n = len(ts)
    lo, hi = cfg["turn_band"]
    out = {
        "fights": n,
        "mean": None,
        "median": None,
        "band_share": None,
        "band": [lo, hi],
        "target": cfg["turn_target"],
    }
    if n == 0:
        return out
    out["mean"] = sum(ts) / n
    out["median"] = median(ts)
    out["band_share"] = sum(1 for t in ts if lo <= t <= hi) / n
    return out
