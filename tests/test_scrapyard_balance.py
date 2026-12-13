"""test_scrapyard_balance.py — Chimera Scrapyard balance tool checks.

Covers studio/balance_formula.py (pure scoring) and studio/balance_check.py
(loading, sampling, seeded fights, report, CLI). Synthetic data lives in the
tests; only the fight/report-order tests load the real game.
"""

import hashlib
import math
import subprocess
import sys
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).parent.parent))

import pytest

import studio.balance_check as bc
import studio.balance_formula as bf

pytestmark = pytest.mark.chimera_scrapyard

ROOT = Path(__file__).parent.parent
GAME_DIR = ROOT / "games" / "chimera_scrapyard"
SLOTS = ["head", "chest", "left_arm", "right_arm", "left_leg", "right_leg"]
TEST_BUILD_SAMPLE = 128


@pytest.fixture(scope="module")
def report_seed1():
    return bc.run_report(
        seed=1, sample=8, game_dir=GAME_DIR, build_sample=TEST_BUILD_SAMPLE
    )


def _part(pid, slot, brand=None, material=None, **stats):
    p = {
        "id": pid, "name": pid, "slot": slot,
        "health": 40, "accuracy": 30, "endurance": 10,
        "power": 10, "speed": 10,
    }
    if brand is not None:
        p["brand"] = brand
    if material is not None:
        p["material"] = material
    p.update(stats)
    return p


def _build_parts(prefix, brand=None, material=None):
    return [_part(f"{prefix}_{s}", s, brand=brand, material=material) for s in SLOTS]


# ---- formula -----------------------------------------------------------------


def test_formula_is_sqrt_of_damage_times_toughness() -> None:
    assert bf.strength(4.0, 9.0) == pytest.approx(6.0)
    parts = _build_parts("plain")
    assert bf.score_build(4.0, 9.0, parts) == pytest.approx(6.0)
    assert bf.bonus_multiplier(parts) == pytest.approx(1.0)


def test_link_bonus_capped_at_five_percent() -> None:
    parts = _build_parts("m", material="scrap")
    assert bf.link_bonus(parts) == pytest.approx(bf.BONUS["link_max"])
    assert bf.bonus_multiplier(parts) == pytest.approx(1.05)
    sparse = _build_parts("s")
    sparse[0]["material"] = "scrap"
    sparse[1]["material"] = "scrap"
    assert bf.link_bonus(sparse) == pytest.approx(0.05 * (1 / 5))


def test_set_bonus_capped_at_fifteen_percent() -> None:
    parts = _build_parts("b", brand="Trueflame")
    assert bf.set_bonus(parts) == pytest.approx(bf.BONUS["set_max"])
    assert bf.bonus_multiplier(parts) == pytest.approx(1.15)


def test_combined_bonus_never_above_twenty_percent() -> None:
    parts = _build_parts("c", brand="Trueflame", material="scrap")
    mult = bf.bonus_multiplier(parts)
    assert mult == pytest.approx(1.0 + bf.BONUS["combined_max"])
    loose = {**bf.BONUS, "link_max": 0.10, "set_max": 0.30}
    assert bf.bonus_multiplier(parts, loose) == pytest.approx(1.0 + bf.BONUS["combined_max"])


def test_set_thresholds_two_four_six() -> None:
    def bonus(n):
        parts = _build_parts("t")
        for i in range(n):
            parts[i]["brand"] = "Trueflame"
        return bf.set_bonus(parts)

    assert bonus(1) == pytest.approx(0.0)
    # flat between thresholds, rising at 2, 4 and 6
    assert bonus(2) == pytest.approx(bonus(3)) == pytest.approx(0.05)
    assert bonus(4) == pytest.approx(bonus(5)) == pytest.approx(0.10)
    assert bonus(6) == pytest.approx(0.15)
    assert bonus(1) < bonus(2) < bonus(4) < bonus(6)


def test_missing_brand_and_material_means_base_only() -> None:
    parts = _build_parts("n")
    assert bf.link_bonus(parts) == 0.0
    assert bf.set_bonus(parts) == 0.0
    assert bf.score_build(2.0, 8.0, parts) == pytest.approx(bf.strength(2.0, 8.0))


# ---- determinism and purity -----------------------------------------------------


def test_same_seed_same_report_text_and_json(report_seed1) -> None:
    text1, payload1 = report_seed1
    text2, payload2 = bc.run_report(
        seed=1, sample=8, game_dir=GAME_DIR, build_sample=TEST_BUILD_SAMPLE
    )
    assert text1 == text2
    assert payload1 == payload2
    assert len(payload1["formula_scores"]) == TEST_BUILD_SAMPLE
    proc = subprocess.run(
        [sys.executable, "-m", "studio.balance_check",
         "--seed", "1", "--sample", "8", "--build-sample", str(TEST_BUILD_SAMPLE),
         "--game-dir", str(GAME_DIR)],
        cwd=ROOT, capture_output=True,
    )
    assert proc.returncode == 0, proc.stderr.decode()
    assert proc.stdout.decode("utf-8").replace("\r\n", "\n") == text1


def test_different_seed_changes_sample_not_formula_scores(report_seed1) -> None:
    _, p1 = report_seed1
    _, p2 = bc.run_report(
        seed=2, sample=8, game_dir=GAME_DIR, build_sample=TEST_BUILD_SAMPLE
    )
    assert p1["formula_scores"] == p2["formula_scores"]
    assert p1["seed"] == 1 and p2["seed"] == 2


def test_tool_changes_no_files() -> None:
    def digest():
        return {
            str(p.relative_to(GAME_DIR)): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in sorted(GAME_DIR.rglob("*")) if p.is_file()
        }

    before = digest()
    bc.run_report(
        seed=3, sample=5, game_dir=GAME_DIR, build_sample=TEST_BUILD_SAMPLE
    )
    assert digest() == before


# ---- synthetic report sections ----------------------------------------------------


def test_ladder_size_check_flags_wrong_counts() -> None:
    def rising(n):
        return [float(i + 1) for i in range(n)]

    ok = {"Low": rising(4), "Mid": rising(7), "High": rising(10)}
    assert bf.ladder_warnings(bc.LADDER_SIZES, ok) == []
    bad = {"Low": rising(3), "Mid": rising(7), "High": rising(10)}
    warnings = bf.ladder_warnings(bc.LADDER_SIZES, bad)
    assert any("Low" in w for w in warnings)
    flat = {"Low": [5.0] * 4, "Mid": rising(7), "High": rising(10)}
    assert any("does not rise" in w for w in bf.ladder_warnings(bc.LADDER_SIZES, flat))


def test_never_chosen_parts_listed() -> None:
    scored = []
    for i in range(60):
        rare = i >= 50
        ids = tuple(("rare_part" if s == "head" else f"common_{s}") for s in SLOTS) if rare \
            else tuple(f"common_{s}" for s in SLOTS)
        scored.append({"ids": ids, "score": 1.0 if rare else 100.0 - i})
    scored.sort(key=lambda e: (-e["score"], e["ids"]))
    missing = bc.never_chosen_parts(scored)
    assert "rare_part" in missing
    assert "common_head" not in missing


def test_too_strong_builds_listed() -> None:
    scored = []
    for i in range(150):
        ids = tuple(f"p{i}_{s}" for s in SLOTS)
        score = 1000.0 if i == 0 else (500.0 if i == 1 else 100.0 - i * 0.01)
        scored.append({"ids": ids, "score": score})
    scored.sort(key=lambda e: (-e["score"], e["ids"]))
    out = bc.too_strong_builds(scored)
    assert out["cutoff"] == pytest.approx(1.15 * (1000.0 + 500.0) / 2)
    assert [e["ids"] for e in out["builds"]] == [list(scored[0]["ids"])]


def _brand_data(brands=("Trueflame", "Icevault", "Quicksilver")):
    parts = []
    for brand in brands:
        for s in SLOTS:
            parts.append(_part(f"{brand}_{s}", s, brand=brand))
    return {"part_slots": list(SLOTS), "parts": parts, "moves": [], "battle": {"core_base": 60}}


def _scored_for(data):
    by_id = bc.parts_by_id(data)
    full = bc._full_set_ids(data)
    scored = []
    scores = {"Trueflame": 100.0, "Icevault": 97.0, "Quicksilver": 105.0}
    for ids, brand in full.items():
        scored.append({"ids": ids, "parts": [by_id[i] for i in ids],
                       "score": scores[brand]})
    mixed_ids = ("Trueflame_head", "Icevault_chest", "Trueflame_left_arm",
                 "Icevault_right_arm", "Trueflame_left_leg", "Icevault_right_leg")
    scored.append({"ids": mixed_ids, "parts": [by_id[i] for i in mixed_ids], "score": 100.0})
    scored.append({"ids": tuple(reversed(mixed_ids)), "parts": [], "score": 90.0})
    scored.sort(key=lambda e: (-e["score"], e["ids"]))
    return scored


def test_full_set_ratio_pass_and_fail() -> None:
    data = _brand_data()
    scored = _scored_for(data)
    entries = {e["brand"]: e for e in bc.brand_set_entries(data, scored)}
    assert entries["Trueflame"]["verdict"] == "PASS"   # ratio 1.00, in band
    assert entries["Trueflame"]["ratio_best"] == pytest.approx(1.0)
    assert entries["Icevault"]["verdict"] == "PASS"    # ratio 0.97, in band
    assert entries["Quicksilver"]["verdict"] == "FAIL"  # ratio 1.05, beats the mix
    assert entries["Quicksilver"]["ratio_best"] == pytest.approx(1.05)
    for e in entries.values():
        assert e["ratio_median"] is not None


def test_myth_theme_check_lists_missing_brand() -> None:
    names = list(bc.BRAND_THEMES)
    data = _brand_data(brands=names[:5])
    for p in data["parts"]:
        p["theme"] = {"Trueflame": "Greek forge", "Icevault": "Norse frost giants"}.get(p["brand"], "x")
    entries = {e["brand"]: e for e in bc.myth_theme_entries(data)}
    assert entries[names[5]]["status"] == "wave 2"   # later-wave brand: expected, not a failure
    wave1_gone = {e["brand"]: e for e in bc.myth_theme_entries(_brand_data(brands=("Trueflame", "Icevault")))}
    assert wave1_gone["Quicksilver"]["status"] == "missing"   # a wave-1 brand must exist
    assert entries["Trueflame"]["status"] == "ok"
    assert entries["Trueflame"]["theme"] == "Greek forge"
    assert entries["Trueflame"]["theme_source"] == "data"
    short = _brand_data()
    short["parts"] = [p for p in short["parts"]
                      if not (p.get("brand") == "Icevault" and p["slot"] == "right_leg")]
    assert {e["brand"]: e for e in bc.myth_theme_entries(short)}["Icevault"]["status"] == "short"


def test_report_says_wave_2_not_a_failing_zero() -> None:
    entries = bc.myth_theme_entries(_brand_data())
    payload = {"seed": 1, "sample": 0, "ladders": [], "turns": {"fights": 0, "mean": None, "median": None,
               "band": (8, 12), "band_share": None, "target": 10.0},
               "too_strong": {"cutoff": 1.0, "top_k": 1, "builds": []}, "never_chosen": [], "sets": [], "bonus_caps": [],
               "myth_themes": entries,
               "formula_vs_fights": {"builds": 0, "fights": 0, "spearman": None, "largest_gaps": []}}
    text = bc.render_report(payload)
    for brand in ("Prismworks", "Mirefaith", "Tidalcapital"):
        assert f"{brand}: wave 2 (not yet built)" in text
    assert "0/6" not in text and "missing" not in text
    assert "Trueflame: 6/6 parts" in text


def test_ladders_read_the_shipped_zone_ladders() -> None:
    session = bc.open_session(GAME_DIR)
    entries = {e["name"]: e for e in bc.ladder_entries(session.executor.call)}
    assert [(n, e["rungs"]) for n, e in entries.items()] == [("Low", 4), ("Mid", 7), ("High", 10)]
    for name, zone_id in bc.LADDER_ZONES.items():
        chk = session.executor.call("ladder_check", zone_id)
        assert entries[name]["strengths"] == [float(x) for x in chk["strengths"]]
        assert "warnings" not in entries[name], entries[name]   # no tie WARN on shipped data
        assert entries[name]["strengths"] == sorted(set(entries[name]["strengths"]))


def test_ladder_entries_warn_on_a_flat_or_missing_ladder() -> None:
    class Fake:
        def __call__(self, fn, *args):
            if fn == "new_run":
                return {}
            if fn == "list_zones":
                return [{"id": "rust_yard", "strengths": [40, 40, 50, 60]}]
            return {"ok": True, "strict": False}

    entries = {e["name"]: e for e in bc.ladder_entries(Fake())}
    assert any("does not rise" in w for w in entries["Low"]["warnings"])
    assert any("0 rungs" in w for w in entries["Mid"]["warnings"])


def test_shipped_set_bonuses_are_inside_the_owner_caps() -> None:
    session = bc.open_session(GAME_DIR)
    entries = bc.bonus_cap_entries(session.executor.call, bc.load_data(GAME_DIR))
    assert {e["brand"] for e in entries} == {"(data cap)", "Trueflame", "Icevault", "Quicksilver"}
    for e in entries:
        assert e["verdict"] == "PASS", e
        if e["parts"] is not None:
            assert e["set_bonus"] <= bf.BONUS["set_max"] + 1e-9
            assert e["combined"] <= bf.BONUS["combined_max"] + 1e-9
    full = [e for e in entries if e["parts"] == 6]
    assert len(full) == 3 and all(e["set_bonus"] > 0.05 for e in full)   # the bonus is really seen


def test_raising_the_set_cap_in_data_fails_the_cap_check(tmp_path) -> None:
    import importlib.util
    import shutil
    import yaml

    spec = importlib.util.spec_from_file_location("scrapyard_content", ROOT / "scripts" / "scrapyard_content.py")
    sc = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(sc)
    game = tmp_path / "chimera_scrapyard"
    shutil.copytree(GAME_DIR, game)
    data = yaml.safe_load((game / "data.yaml").read_text(encoding="utf-8"))
    data["set_bonuses"]["cap"] = 50
    data["set_bonuses"]["brands"]["Trueflame"][-1]["power_pct"] = 45
    (game / "data.yaml").write_text(yaml.safe_dump(data, sort_keys=False), encoding="utf-8")
    sc.DATA_YAML = game / "data.yaml"
    (game / "content.lua").write_text(sc.render(), encoding="utf-8", newline="\n")
    session = bc.open_session(game)
    entries = bc.bonus_cap_entries(session.executor.call, bc.load_data(game))
    failed = [e for e in entries if e["verdict"] == "FAIL"]
    assert any(e["brand"] == "(data cap)" for e in failed)
    tf6 = next(e for e in entries if e["brand"] == "Trueflame" and e["parts"] == 6)
    assert tf6["verdict"] == "FAIL" and tf6["set_bonus"] > bf.BONUS["set_max"]


def test_default_probes_every_build_and_never_samples(monkeypatch, capsys) -> None:
    """Sampling is opt-in: the tests pass build_sample, the defaults must not."""
    monkeypatch.setattr(bc, "probe_stats", lambda call, data, ids: (1.0, 1.0))
    data = bc.load_data(GAME_DIR)
    assert len(bc.score_builds(None, data)) == 14_400

    seen = []

    def fake_score_builds(call, data, build_sample=None):
        seen.append(build_sample)
        raise RuntimeError("stop after scoring")

    session = SimpleNamespace(executor=SimpleNamespace(call=None))
    monkeypatch.setattr(bc, "open_session", lambda game_dir: session)
    monkeypatch.setattr(bc, "score_builds", fake_score_builds)
    with pytest.raises(RuntimeError, match="stop after scoring"):
        bc.run_report(game_dir=GAME_DIR)
    # The CLI with no --build-sample reaches the same full scoring.
    assert bc.main(["--game-dir", str(GAME_DIR)]) == 2
    assert "stop after scoring" in capsys.readouterr().err
    assert seen == [None, None]


# ---- CLI and real-data report -----------------------------------------------------


def test_cli_exit_2_on_unreadable_data(tmp_path) -> None:
    proc = subprocess.run(
        [sys.executable, "-m", "studio.balance_check",
         "--game-dir", str(tmp_path / "does_not_exist")],
        cwd=ROOT, capture_output=True,
    )
    assert proc.returncode == 2


def test_turn_stats_reported_for_fixed_seed(report_seed1) -> None:
    text, payload = report_seed1
    t = payload["turns"]
    assert t["fights"] > 0
    assert math.isfinite(t["mean"]) and math.isfinite(t["median"])
    assert 0.0 <= t["band_share"] <= 1.0
    assert t["target"] == pytest.approx(bf.BONUS["turn_target"])
    assert "== Turns per fight ==" in text
    assert "reported only" in text


def test_report_has_all_sections_in_order(report_seed1) -> None:
    text, _ = report_seed1
    order = [
        "== Ladders ==", "== Turns per fight ==", "== Builds too strong ==",
        "== Parts never chosen ==", "== Sets that lose ==", "== Myth themes ==",
        "== Formula vs fights ==",
    ]
    pos = [text.index(s) for s in order]
    assert pos == sorted(pos)
