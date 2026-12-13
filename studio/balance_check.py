"""balance_check.py — developer balance tool for Chimera Scrapyard.

Reads games/chimera_scrapyard/data.yaml, scores every legal build with
studio.balance_formula, runs seeded greedy fights for the score outliers and a
random sample through the public Lua functions (new_run, generate_foe,
begin_fight, list_moves, list_targets, take_turn), and prints a deterministic
report. Same seed in, same report out.

Reads only; writes nothing to disk unless --out is given. Exit 0 always
unless the data cannot be read (exit 2); checks report, they do not gate.
"""

from __future__ import annotations

import argparse
import itertools
import json
import math
import random
import sys
from pathlib import Path
from statistics import median

import yaml

import studio.balance_formula as bf
import studio.balance_sample as bs
from studio.runtime import load_game

GAME_ID = "chimera_scrapyard"
DEFAULT_GAME_DIR = Path(__file__).parent.parent / "games" / GAME_ID

PROBE_SEED = 1          # fixed reference foe for every strength probe
ARMOR_REF_HIT = 25      # a typical foe hit: each armor point trims 1/25 of it (toughness model)
FIGHTS_PER_BUILD = 5    # seeded fights per sampled build
TOP_BUILDS = 50         # "parts never chosen" looks at the top this many
LADDER_SIZES = {"Low": 4, "Mid": 7, "High": 10}
LADDER_ZONES = {"Low": "rust_yard", "Mid": "cold_storage", "High": "slag_row"}
WAVE_1 = ("Trueflame", "Icevault", "Quicksilver")   # brands built so far; the rest are wave 2
BRAND_THEMES = {
    "Trueflame": "Greek forge",
    "Icevault": "Norse frost giants",
    "Quicksilver": "Mercury",
    "Prismworks": "Horus",
    "Mirefaith": "Hydra",
    "Tidalcapital": "Tiamat",
}
_MOD = 2 ** 31


# ---- loading -----------------------------------------------------------------


def resolve_game_dir(path) -> Path:
    p = Path(path)
    if (p / "data.yaml").exists():
        return p
    if (p / GAME_ID / "data.yaml").exists():
        return p / GAME_ID
    return p


def load_data(game_dir: Path) -> dict:
    return yaml.safe_load((game_dir / "data.yaml").read_text(encoding="utf-8"))


def open_session(game_dir: Path):
    return load_game(game_dir.name, seed=1, games_dir=game_dir.parent)


def slots_of(data: dict) -> list[str]:
    slots = data.get("part_slots")
    if slots:
        return list(slots)
    seen = []
    for p in data.get("parts", []):
        if p.get("slot") and p["slot"] not in seen:
            seen.append(p["slot"])
    return seen


def parts_by_id(data: dict) -> dict:
    return {p["id"]: p for p in data.get("parts", [])}


# ---- builds and the strength probe --------------------------------------------


def enumerate_builds(data: dict):
    """Every legal build: one part per slot, in slot order."""
    slots = slots_of(data)
    by_slot = {s: [p for p in data.get("parts", []) if p.get("slot") == s] for s in slots}
    if not slots or any(not by_slot[s] for s in slots):
        return
    for combo in itertools.product(*(by_slot[s] for s in slots)):
        yield {"ids": tuple(p["id"] for p in combo), "parts": list(combo)}


def _runtime_part(part: dict, moves: list) -> dict:
    p = {k: v for k, v in part.items()
         if k not in ("price", "description", "health", "material", "theme")}
    p["health"] = part["health"]
    p["max_health"] = part["health"]
    p["is_destroyed"] = False
    p["uses"] = {m["id"]: m["uses"] for m in moves if m.get("part") == part["id"]}
    return p


def _equip(call, data: dict, ids, seed: int, strip_brand: bool = False):
    """new_run + the build's parts in place, then begin_fight (which prepares
    health, uses and core through the public rules)."""
    state = call("new_run", seed)
    by_id = parts_by_id(data)
    moves = data.get("moves", [])
    for slot, pid in zip(slots_of(data), ids):
        rp = _runtime_part(by_id[pid], moves)
        if strip_brand:
            rp.pop("brand", None)   # no brand, so the game grants no set bonus
        state["player"]["parts"][slot] = rp
    return call("begin_fight", state)["state"]


def probe_stats(call, data: dict, ids, strip_brand: bool = False) -> tuple[float, float]:
    """(avg damage per turn, effective toughness) from list_moves/list_targets.

    avg damage = the best expected damage of the strongest usable attack move,
    hit chance included (full hits count 1, glancing hits count 1/2).
    toughness = core_max + sum of part max_health, read back from the fight.
    """
    st = _equip(call, data, ids, PROBE_SEED, strip_brand)
    best = 0.0
    for m in call("list_moves", st, "player"):
        if not m.get("usable") or (m.get("power") or 0) <= 0:
            continue
        exp = 0.0
        for t in call("list_targets", st, m["id"]):
            if not t.get("allowed"):
                continue
            chance = (t["hit_chance"] - 0.5 * t.get("glance_chance", 0)) / 100.0
            exp = max(exp, chance * (t["part_damage"] + t["core_damage"]))
        best = max(best, exp)
    status = call("status", st, "player")
    toughness = status["core_max"] + sum(
        p["max_health"] for p in st["player"]["parts"].values()
    )
    # set-bonus armor (the game's own armor_bonus) cuts every hit taken
    toughness *= 1.0 + (st["player"].get("armor_bonus") or 0) / ARMOR_REF_HIT
    return best, toughness


def _link_only(parts: list[dict]) -> list[dict]:
    """The set bonus is measured from the game itself (probe_stats runs the real
    set bonuses: power, accuracy, armor), so the formula adds only the link bonus."""
    return [{k: v for k, v in p.items() if k != "brand"} for p in parts]


def score_builds(call, data: dict, build_sample: int | None = None) -> list[dict]:
    by_id = parts_by_id(data)
    builds = enumerate_builds(data)
    if build_sample is not None:
        builds = bs.seeded_build_sample(
            list(builds), build_sample, required_ids=_full_set_ids(data)
        )
    scored = []
    for b in builds:
        avg, tough = probe_stats(call, data, b["ids"])
        parts = [by_id[i] for i in b["ids"]]
        scored.append({
            **b,
            "avg_damage": avg,
            "toughness": tough,
            "score": bf.score_build(avg, tough, _link_only(parts)),
        })
    scored.sort(key=lambda e: (-e["score"], e["ids"]))
    return scored


# ---- ladders -------------------------------------------------------------------


def ladder_entries(call) -> list[dict]:
    """Rung strengths read from the shipped zones: list_zones (zones.lua), whose
    strengths come from ladder_check, the game's own ladder rule. Low/Mid/High are
    the three wave-1 zones; strength is a rung's foe scale in percent."""
    zones = {z["id"]: z for z in call("list_zones", call("new_run", PROBE_SEED))}
    ladders = {}
    entries = []
    for name, zone_id in LADDER_ZONES.items():
        z = zones.get(zone_id)
        strengths = [float(x) for x in (z["strengths"] if z else [])]
        chk = call("ladder_check", zone_id) if z else {"ok": False, "reason": "no such zone"}
        ladders[name] = strengths
        e = {
            "name": name,
            "zone": zone_id,
            "rungs": len(strengths),
            "expected": LADDER_SIZES[name],
            "strengths": strengths,
        }
        if not chk.get("ok"):
            e.setdefault("warnings", []).append(f"{name}: {chk.get('reason', 'ladder invalid')}")
        entries.append(e)
    for w in bf.ladder_warnings(LADDER_SIZES, ladders):
        for e in entries:
            if w.startswith(e["name"] + ":"):
                e.setdefault("warnings", []).append(w)
    return entries


# ---- fights ----------------------------------------------------------------------


def _fight_seed(seed: int, build_i: int, fight_i: int) -> int:
    return (seed * 1000003 + build_i * 7919 + fight_i * 104729 + 3) % _MOD


def _greedy(call, state):
    """Highest hit_chance x (part + core damage) over usable attack moves;
    first wins ties. Falls back to any usable action so a fight never stalls."""
    best = None
    fallback = None
    for m in call("list_moves", state, "player"):
        if not m.get("usable"):
            continue
        for t in call("list_targets", state, m["id"]):
            if not t.get("allowed"):
                continue
            if fallback is None:
                fallback = (m["id"], t["target"])
            if (m.get("power") or 0) > 0:
                v = t["hit_chance"] * (t["part_damage"] + t["core_damage"])
                if best is None or v > best[0]:
                    best = (v, m["id"], t["target"])
    if best is not None:
        return best[1], best[2]
    return fallback if fallback else (None, None)


def play_fight(call, data: dict, ids, seed: int) -> tuple[bool, int]:
    state = _equip(call, data, ids, seed)
    while state["phase"] == "fight":
        action, target = _greedy(call, state)
        if action is None:
            break
        state = call("take_turn", state, action, target)["state"]
    return state["phase"] == "won", int(state.get("turn_no", 0))


def select_fight_indexes(n: int, sample: int, seed: int) -> list[int]:
    """Top and bottom top_fraction of scored builds, plus a seeded random sample."""
    k = max(1, math.ceil(n * bf.BONUS["top_fraction"]))
    idx = set(range(k)) | set(range(n - k, n))
    rng = random.Random(seed)
    idx.update(rng.sample(range(n), min(max(sample, 0), n)))
    return sorted(idx)


def run_fights(call, data: dict, scored: list[dict], seed: int, sample: int):
    results = {}
    for pos, i in enumerate(select_fight_indexes(len(scored), sample, seed)):
        wins = 0
        turns = []
        for f in range(FIGHTS_PER_BUILD):
            won, tn = play_fight(call, data, scored[i]["ids"], _fight_seed(seed, i, f))
            wins += int(won)
            turns.append(tn)
        results[i] = {
            "wins": wins,
            "fights": FIGHTS_PER_BUILD,
            "turns": turns,
            "win_rate": wins / FIGHTS_PER_BUILD,
        }
    all_turns = [t for r in results.values() for t in r["turns"]]
    return results, all_turns


# ---- report sections -------------------------------------------------------------


def too_strong_builds(scored: list[dict]) -> dict:
    cutoff, k = bf.too_strong_cutoff([e["score"] for e in scored])
    flagged = [{"ids": list(e["ids"]), "score": e["score"]}
               for e in scored if e["score"] > cutoff]
    return {"cutoff": cutoff, "top_k": k, "builds": flagged}


def never_chosen_parts(scored: list[dict], top_n: int = TOP_BUILDS) -> list[str]:
    universe = set()
    for e in scored:
        universe.update(e["ids"])
    chosen = set()
    for e in scored[:top_n]:
        chosen.update(e["ids"])
    return sorted(universe - chosen)


def _full_set_ids(data: dict) -> dict:
    """ids tuple -> brand, for each brand holding a full six-part body."""
    slots = slots_of(data)
    by_brand: dict = {}
    for p in data.get("parts", []):
        if p.get("brand"):
            by_brand.setdefault(p["brand"], []).append(p)
    out = {}
    for brand, parts in by_brand.items():
        if len(parts) != len(slots):
            continue
        if {p.get("slot") for p in parts} != set(slots):
            continue
        order = {s: i for i, s in enumerate(slots)}
        ids = tuple(p["id"] for p in sorted(parts, key=lambda p: order[p["slot"]]))
        out[ids] = brand
    return out


def brand_set_entries(data: dict, scored: list[dict]) -> list[dict]:
    full_sets = _full_set_ids(data)
    scored_by_ids = {e["ids"]: e for e in scored}
    mixed = [e for e in scored if e["ids"] not in full_sets]
    if not mixed:
        return []
    best_mixed = max(e["score"] for e in mixed)
    mix_median = median(e["score"] for e in mixed)
    entries = []
    for ids in sorted(full_sets, key=lambda t: (full_sets[t], t)):
        e = scored_by_ids.get(ids)
        if e is None:
            continue
        ratio_best = e["score"] / best_mixed if best_mixed else None
        ratio_med = e["score"] / mix_median if mix_median else None
        entries.append({
            "brand": full_sets[ids],
            "ids": list(ids),
            "set_score": e["score"],
            "best_mixed": best_mixed,
            "mix_median": mix_median,
            "ratio_best": ratio_best,
            "ratio_median": ratio_med,
            "verdict": bf.set_verdict(ratio_best),
        })
    return entries


def _scrap_fill(data: dict) -> dict:
    """slot -> the first brandless part of that slot (the filler for a partial set)."""
    fill = {}
    for p in data.get("parts", []):
        if not p.get("brand") and p.get("slot") not in fill:
            fill[p["slot"]] = p["id"]
    return fill


def bonus_cap_entries(call, data: dict) -> list[dict]:
    """The owner caps, checked on the SHIPPED numbers: for every brand tier, build the
    set (that many brand parts, scrap for the rest), play the probe with and without the
    game's real set bonus and take the strength gain. FAIL if the gain is above set_max,
    the gain plus the link bonus above combined_max, or the data's own caps (the power
    cap, a tier's power_pct) above set_max. Pure measurement; nothing is written."""
    cfg = bf.BONUS
    slots = slots_of(data)
    by_id = parts_by_id(data)
    fill = _scrap_fill(data)
    sb = data.get("set_bonuses") or {}
    limit_pct = cfg["set_max"] * 100
    out = []
    if sb.get("cap") is not None:
        out.append({"brand": "(data cap)", "parts": None, "power_pct": sb["cap"],
                    "set_bonus": None, "link_bonus": None, "combined": None,
                    "verdict": "PASS" if sb["cap"] <= limit_pct else "FAIL",
                    "reason": "" if sb["cap"] <= limit_pct else f"power cap {sb['cap']} above {limit_pct:g}"})
    for brand in sorted(sb.get("brands") or {}):
        brand_parts = {p["slot"]: p["id"] for p in data.get("parts", []) if p.get("brand") == brand}
        for tier in sb["brands"][brand]:
            n = tier["parts"]
            ids = tuple(brand_parts.get(s) if i < n and s in brand_parts else fill.get(s)
                        for i, s in enumerate(slots))
            if any(i is None for i in ids):
                continue
            parts = [by_id[i] for i in ids]
            real = bf.strength(*probe_stats(call, data, ids))
            base = bf.strength(*probe_stats(call, data, ids, strip_brand=True))
            gain = real / base - 1.0 if base else 0.0
            link = bf.link_bonus(_link_only(parts), cfg)
            combined = gain + link
            reasons = []
            if gain > cfg["set_max"] + 1e-9:
                reasons.append(f"set bonus {gain * 100:.1f}% above {cfg['set_max'] * 100:g}%")
            if combined > cfg["combined_max"] + 1e-9:
                reasons.append(f"combined {combined * 100:.1f}% above {cfg['combined_max'] * 100:g}%")
            if (tier.get("power_pct") or 0) > limit_pct:
                reasons.append(f"power {tier['power_pct']} above {limit_pct:g}")
            out.append({"brand": brand, "parts": n, "power_pct": tier.get("power_pct") or 0,
                        "set_bonus": gain, "link_bonus": link, "combined": combined,
                        "verdict": "FAIL" if reasons else "PASS", "reason": "; ".join(reasons)})
    return out


def _data_theme(data: dict, brand: str):
    for key in ("themes", "brands", "set_themes"):
        m = data.get(key)
        if isinstance(m, dict):
            v = m.get(brand)
            if isinstance(v, dict):
                v = v.get("theme")
            if isinstance(v, str):
                return v
    return None


def myth_theme_entries(data: dict) -> list[dict]:
    entries = []
    for brand, expected_theme in BRAND_THEMES.items():
        parts = [p for p in data.get("parts", []) if p.get("brand") == brand]
        count = len(parts)
        if count == 0 and brand not in WAVE_1:
            status = "wave 2"
        elif count == 0:
            status = "missing"
        elif count < len(slots_of(data)):
            status = "short"
        else:
            status = "ok"
        part_theme = next((p["theme"] for p in parts if p.get("theme")), None)
        entries.append({
            "brand": brand,
            "parts": count,
            "expected": len(slots_of(data)),
            "theme": part_theme or _data_theme(data, brand) or expected_theme,
            "theme_source": "data" if (part_theme or _data_theme(data, brand)) else "expected",
            "status": status,
        })
    return entries


def fight_correlation(scored: list[dict], results: dict) -> dict:
    xs, ys, idxs = [], [], []
    for i, e in enumerate(scored):
        r = results.get(i)
        if r is not None:
            xs.append(e["score"])
            ys.append(r["win_rate"])
            idxs.append(i)
    rho = bf.spearman(xs, ys)
    rx = bf.rankdata(xs) if xs else []
    ry = bf.rankdata(ys) if ys else []
    gaps = sorted(
        ({"ids": list(scored[i]["ids"]), "score": scored[i]["score"],
          "win_rate": results[i]["win_rate"],
          "score_rank": rx[j], "fight_rank": ry[j],
          "rank_gap": abs(rx[j] - ry[j])}
         for j, i in enumerate(idxs)),
        key=lambda g: (-g["rank_gap"], g["ids"]),
    )[:5]
    return {
        "builds": len(xs),
        "fights": sum(results[i]["fights"] for i in idxs),
        "spearman": rho,
        "largest_gaps": gaps,
    }


# ---- report ------------------------------------------------------------------------


def _fmt(x, nd=4):
    return "n/a" if x is None else f"{x:.{nd}f}"


def render_report(p: dict) -> str:
    b = bf.BONUS
    lines = []
    lines.append("Chimera Scrapyard balance report")
    lines.append(f"seed={p['seed']} sample={p['sample']}")
    lines.append(
        "thresholds: "
        f"link<=+{b['link_max'] * 100:.1f}% "
        f"set<=+{b['set_max'] * 100:.1f}% (tiers {', '.join(map(str, b['set_thresholds']))}) "
        f"combined<=+{b['combined_max'] * 100:.1f}% | "
        f"too-strong>{b['too_strong_ratio']}x top-{b['top_fraction'] * 100:g}% median | "
        f"rivals {b['rivals_low']}-{b['rivals_high']} of best mixed | "
        f"turn target ~{b['turn_target']:g} (reported only)"
    )
    lines.append("")

    lines.append("== Ladders ==")
    for e in p["ladders"]:
        strengths = " -> ".join(f"{s:g}%" for s in e["strengths"])
        warn = ("  WARN " + "; ".join(e["warnings"])) if e.get("warnings") else ""
        lines.append(
            f"{e['name']}: {e['rungs']} rungs (expected {e['expected']}), "
            f"foe scale {strengths}{warn}"
        )
    lines.append("")

    t = p["turns"]
    lines.append("== Turns per fight ==")
    lines.append(
        f"fights={t['fights']} mean={_fmt(t['mean'], 2)} median={_fmt(t['median'], 2)} "
        f"share {t['band'][0]}-{t['band'][1]} turns={_fmt(t['band_share'] * 100 if t['band_share'] is not None else None, 1)}% "
        f"target ~{t['target']:g} (reported only)"
    )
    lines.append("")

    ts = p["too_strong"]
    lines.append("== Builds too strong ==")
    lines.append(f"cutoff={_fmt(ts['cutoff'], 4)} (top {ts['top_k']} median x {b['too_strong_ratio']}); flagged={len(ts['builds'])}")
    for e in ts["builds"][:20]:
        lines.append(f"  {_fmt(e['score'], 3)}  {'/'.join(e['ids'])}")
    if len(ts["builds"]) > 20:
        lines.append(f"  ... and {len(ts['builds']) - 20} more")
    lines.append("")

    lines.append("== Parts never chosen ==")
    lines.append(f"top {TOP_BUILDS} builds; never chosen: {', '.join(p['never_chosen']) if p['never_chosen'] else 'none'}")
    lines.append("")

    lines.append("== Sets that lose ==")
    if not p["sets"]:
        lines.append("no brand holds a full six-part set in this data")
    for e in p["sets"]:
        lines.append(
            f"{e['brand']}: set={_fmt(e['set_score'], 3)} best_mixed={_fmt(e['best_mixed'], 3)} "
            f"ratio_best={_fmt(e['ratio_best'])} mix_median={_fmt(e['mix_median'], 3)} "
            f"ratio_median={_fmt(e['ratio_median'])} {e['verdict']}"
        )
    lines.append("")

    lines.append("== Bonus caps ==")
    lines.append(
        f"owner caps: set power <={b['set_max'] * 100:g}%, set strength <=+{b['set_max'] * 100:g}%, "
        f"with link <=+{b['combined_max'] * 100:g}% (measured on the shipped set bonuses)"
    )
    for e in p["bonus_caps"]:
        if e["parts"] is None:
            lines.append(f"{e['brand']}: {e['power_pct']} {e['verdict']}"
                         + (f"  {e['reason']}" if e["reason"] else ""))
            continue
        lines.append(
            f"{e['brand']} {e['parts']}: set={e['set_bonus'] * 100:+.1f}% link={e['link_bonus'] * 100:+.1f}% "
            f"combined={e['combined'] * 100:+.1f}% {e['verdict']}"
            + (f"  {e['reason']}" if e["reason"] else "")
        )
    lines.append("")

    lines.append("== Myth themes ==")
    for e in p["myth_themes"]:
        if e["status"] == "wave 2":
            lines.append(
                f"{e['brand']}: wave 2 (not yet built), theme=\"{e['theme']}\" ({e['theme_source']})"
            )
            continue
        mark = "" if e["status"] == "ok" else f"  <-- {e['status']}"
        lines.append(
            f"{e['brand']}: {e['parts']}/{e['expected']} parts, theme=\"{e['theme']}\" "
            f"({e['theme_source']}){mark}"
        )
    lines.append("")

    fvf = p["formula_vs_fights"]
    lines.append("== Formula vs fights ==")
    lines.append(
        f"builds={fvf['builds']} fights={fvf['fights']} spearman={_fmt(fvf['spearman'])}"
    )
    for g in fvf["largest_gaps"]:
        lines.append(
            f"  gap={_fmt(g['rank_gap'], 1)} score_rank={_fmt(g['score_rank'], 1)} "
            f"fight_rank={_fmt(g['fight_rank'], 1)} win_rate={_fmt(g['win_rate'], 2)} "
            f"{'/'.join(g['ids'])}"
        )
    lines.append("")
    return "\n".join(lines) + "\n"


def run_report(
    seed: int = 1,
    sample: int = 200,
    game_dir=None,
    build_sample: int | None = None,
) -> tuple[str, dict]:
    game_dir = resolve_game_dir(game_dir if game_dir is not None else DEFAULT_GAME_DIR)
    data = load_data(game_dir)
    session = open_session(game_dir)
    call = session.executor.call

    scored = score_builds(call, data, build_sample=build_sample)
    ladders = ladder_entries(call)
    results, all_turns = run_fights(call, data, scored, seed, sample)

    payload = {
        "seed": seed,
        "sample": sample,
        "thresholds": {k: (list(v) if isinstance(v, tuple) else v) for k, v in bf.BONUS.items()},
        "ladders": ladders,
        "turns": bf.turn_summary(all_turns),
        "too_strong": too_strong_builds(scored),
        "never_chosen": never_chosen_parts(scored),
        "sets": brand_set_entries(data, scored),
        "bonus_caps": bonus_cap_entries(call, data),
        "myth_themes": myth_theme_entries(data),
        "formula_scores": [
            {"ids": list(e["ids"]), "score": e["score"],
             "avg_damage": e["avg_damage"], "toughness": e["toughness"]}
            for e in scored
        ],
        "formula_vs_fights": fight_correlation(scored, results),
    }
    return render_report(payload), payload


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="studio.balance_check")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--sample", type=int, default=200)
    ap.add_argument("--build-sample", type=int, default=None)
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--game-dir", default=None)
    ap.add_argument("--out", default=None)
    args = ap.parse_args(argv)
    try:
        text, payload = run_report(
            seed=args.seed,
            sample=args.sample,
            game_dir=args.game_dir,
            build_sample=args.build_sample,
        )
    except Exception as exc:
        print(f"balance_check: {exc}", file=sys.stderr)
        return 2
    out = json.dumps(payload, indent=2, sort_keys=True) if args.json else text
    if not out.endswith("\n"):
        out += "\n"
    if args.out:
        Path(args.out).write_text(out, encoding="utf-8")
    sys.stdout.write(out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
