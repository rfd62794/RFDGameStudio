"""test_chimera_scrapyard_parts.py — Scrapyard demo 4: generated content,
part pools, scrap ranges, themed sets and the per-difficulty build budget."""

import itertools
import random
import subprocess
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

import pytest
import yaml

from studio.runtime import load_game

pytestmark = pytest.mark.chimera_scrapyard

ROOT = Path(__file__).parent.parent
GAME_DIR = ROOT / "games" / "chimera_scrapyard"
DATA = yaml.safe_load((GAME_DIR / "data.yaml").read_text(encoding="utf-8"))
PARTS = DATA["parts"]
PART_DATA = {p["id"]: p for p in PARTS}
SLOTS = ["head", "chest", "left_arm", "right_arm", "left_leg", "right_leg"]
SCRAP_IDS = [p["id"] for p in PARTS if p.get("pool") == "scrap"]
STARTER_IDS = {
    "head": "head_basic", "chest": "chest_basic",
    "left_arm": "arm_basic", "right_arm": "arm_pile",
    "left_leg": "leg_basic", "right_leg": "leg_sprint",
}
BRANDS = ["Trueflame", "Icevault", "Quicksilver"]
BUDGET = DATA["build_budget"]
EFFECT_NAMES = {"lock", "brace", "evade", "repair", "hold", "stagger", "core_pass"}
MOVE_KINDS = {"strike", "shot", "guard", "utility"}


@pytest.fixture(scope="module")
def session():
    return load_game("chimera_scrapyard", seed=42)


@pytest.fixture(scope="module")
def c(session):
    return session.executor.call


def _brand_build(brand):
    return {s: f"{brand}_{s}" for s in SLOTS}


def _ids(build):
    return [build[s] for s in SLOTS]


def _expected_cost(part):
    if "cost" in part:
        return part["cost"]
    w = BUDGET["weights"]
    return int(BUDGET["base"] + sum(
        part[k] * w[k] for k in ("health", "accuracy", "endurance", "power", "speed")) + 0.5)


def _greedy(c, state):
    best = None
    for m in c("list_moves", state, "player"):
        if not m["usable"] or m["power"] <= 0:
            continue
        for t in c("list_targets", state, m["id"]):
            if t["allowed"]:
                v = t["hit_chance"] * (t["part_damage"] + t["core_damage"])
                if best is None or v > best[0]:
                    best = (v, m["id"], t["target"])
    return best[1], best[2]


def _play(c, seed, build=None, difficulty=None, fights=1):
    opts = {}
    if build is not None:
        opts["build"] = build
    if difficulty is not None:
        opts["difficulty"] = difficulty
    st = c("begin_fight", c("new_run", seed, opts))["state"]
    while st["phase"] == "fight":
        action, target = _greedy(c, st)
        st = c("take_turn", st, action, target)["state"]
    return st


# ---- generated content -----------------------------------------------------------


def test_content_lua_is_current() -> None:
    proc = subprocess.run(
        [sys.executable, str(ROOT / "scripts" / "scrapyard_content.py"), "--check"],
        cwd=ROOT, capture_output=True,
    )
    assert proc.returncode == 0, proc.stderr.decode()


def test_content_lua_defines_the_same_sections_as_data(session) -> None:
    src = (GAME_DIR / "content.lua").read_text(encoding="utf-8")
    assert "SCRAPYARD_CONTENT" in src
    # every top-level data section except `game` is emitted
    for key in DATA:
        if key == "game":
            continue
        assert f"\n  {key} = " in src or src.rstrip().endswith(f"{key} = {{")


# ---- pools and counts --------------------------------------------------------------


def test_thirty_parts_and_four_per_slot_minimum() -> None:
    assert len(PARTS) == 30
    by_slot = Counter(p["slot"] for p in PARTS)
    assert set(by_slot) == set(SLOTS)
    assert all(by_slot[s] >= 4 for s in SLOTS)


def test_every_part_has_pool_and_scrap_pool_is_the_starter_twelve() -> None:
    assert len(SCRAP_IDS) == 12
    for p in PARTS:
        assert p.get("pool"), p["id"]
    for p in PARTS:
        if p["pool"] == "scrap":
            assert "brand" not in p
        else:
            assert p["pool"] == p["brand"]


def test_brand_parts_have_brand_theme_material_and_description() -> None:
    themes = DATA["themes"]
    for p in PARTS:
        if p.get("brand"):
            assert p["brand"] in BRANDS
            assert p["id"].startswith(p["brand"] + "_")
            assert p["id"].endswith("_" + p["slot"])
            assert p.get("material")
            assert p.get("description")
            assert themes[p["brand"]]


def test_scrap_ranges_cover_their_stats() -> None:
    for p in PARTS:
        if p.get("pool") != "scrap":
            continue
        rng = p.get("range")
        assert rng, p["id"]
        for stat in ("health", "accuracy", "endurance", "power", "speed"):
            lo, hi = rng[stat]
            assert lo <= p[stat] <= hi, (p["id"], stat)
            assert 0.8 * p[stat] - 1 <= lo and hi <= 1.2 * p[stat] + 1


def test_every_part_has_one_or_two_moves_with_unique_ids_and_known_kinds() -> None:
    per_part = Counter(m["part"] for m in DATA["moves"])
    assert set(per_part) == set(PART_DATA)
    assert all(1 <= n <= 2 for n in per_part.values())
    ids = [m["id"] for m in DATA["moves"]] + [s["id"] for s in DATA["skills"]] + [DATA["battle"]["ram"]["id"]]
    assert len(ids) == len(set(ids))
    for m in DATA["moves"]:
        assert m["kind"] in MOVE_KINDS
        if "effect" in m:
            assert m["effect"]["name"] in EFFECT_NAMES


def test_brand_bodies_cover_all_six_slots() -> None:
    for brand in BRANDS:
        slots = {p["slot"] for p in PARTS if p.get("brand") == brand}
        assert slots == set(SLOTS), brand


# ---- build budget --------------------------------------------------------------------


def test_cost_formula_matches_lua_for_every_part(c) -> None:
    for p in PARTS:
        build = dict(STARTER_IDS)
        build[p["slot"]] = p["id"]
        # recompute expected total by swapping in python
        total = sum(_expected_cost(PART_DATA[STARTER_IDS[s]]) for s in SLOTS) - _expected_cost(PART_DATA[STARTER_IDS[p["slot"]]]) + _expected_cost(p)
        assert c("build_cost", build) == total, p["id"]


def test_starter_build_costs_85_or_less(c) -> None:
    cost = c("build_cost", STARTER_IDS)
    assert cost == sum(_expected_cost(PART_DATA[STARTER_IDS[s]]) for s in SLOTS)
    assert cost <= BUDGET["caps"]["hard"]


def test_each_full_brand_body_costs_over_100_and_at_most_120(c) -> None:
    for brand in BRANDS:
        build = _brand_build(brand)
        cost = c("build_cost", _ids(build))
        assert 100 < cost <= 120, (brand, cost)
        chk = c("check_build", build, "easy")
        assert chk["ok"] and chk["cost"] == cost and chk["cap"] == 120


def test_check_build_shapes_and_reasons(c) -> None:
    starter = [STARTER_IDS[s] for s in SLOTS]
    ok = c("check_build", starter, "normal")
    assert ok["ok"] and ok["cost"] == c("build_cost", STARTER_IDS) and ok["cap"] == 100
    assert not ok["bonuses"]  # empty Lua table crosses the bridge as {}
    # no difficulty means no cap
    free = c("check_build", _brand_build("Trueflame"), None)
    assert free["ok"] and "cap" not in free
    # over budget on hard
    tf = c("check_build", _brand_build("Trueflame"), "hard")
    assert tf["ok"] is False and tf["reason"] == "over budget" and tf["cap"] == 85
    # invalid inputs
    assert c("check_build", starter[:5] + ["nope"], None)["reason"] == "unknown part"
    assert c("check_build", starter[:5], None)["reason"] == "missing slot"
    dup = list(starter)
    dup[1] = dup[0]
    assert c("check_build", dup, None)["reason"] == "duplicate slot"
    wrong = dict(STARTER_IDS, head="arm_basic")
    assert c("check_build", wrong, None)["reason"] == "wrong slot"
    assert c("check_build", STARTER_IDS, "nightmare")["reason"] == "unknown difficulty"
    assert c("build_cost", ["nope"] * 6) is None


def test_build_cost_accepts_id_list_and_slot_map(c) -> None:
    ids = [STARTER_IDS[s] for s in SLOTS]
    assert c("build_cost", ids) == c("build_cost", STARTER_IDS)


# ---- new_run options and refusals -----------------------------------------------------


def test_new_run_without_opts_is_unchanged(c) -> None:
    a = c("new_run", 5)
    b = c("new_run", 5, {})
    assert a == b
    assert "difficulty" not in a


def test_new_run_with_difficulty_and_build(c) -> None:
    build = _brand_build("Icevault")
    st = c("new_run", 5, {"difficulty": "Easy", "build": build})
    assert st["difficulty"] == "easy"
    for s in SLOTS:
        assert st["player"]["parts"][s]["id"] == build[s]
    ids = _ids(build)
    st2 = c("new_run", 5, {"build": ids})
    assert "difficulty" not in st2
    for s in SLOTS:
        assert st2["player"]["parts"][s]["id"] == build[s]


def test_new_run_rejects_invalid_and_over_budget_builds(c) -> None:
    with pytest.raises(Exception):
        c("new_run", 1, {"build": {"head": "nope", "chest": "chest_basic", "left_arm": "arm_basic",
                                   "right_arm": "arm_pile", "left_leg": "leg_basic", "right_leg": "leg_sprint"}})
    with pytest.raises(Exception):
        c("new_run", 1, {"difficulty": "hard", "build": _brand_build("Trueflame")})
    with pytest.raises(Exception):
        c("new_run", 1, {"difficulty": "nightmare"})


def test_equip_refuses_over_budget_and_state_is_unchanged(c) -> None:
    st = c("new_run", 5, {"difficulty": "hard"})
    st["bag"] = {"items": [{"id": "chest_heavy", "slot": "chest", "health": 45, "max_health": 45,
                            "is_destroyed": False, "accuracy": 5, "endurance": 65, "power": 12,
                            "speed": 0, "name": "Blast Shield Torso", "uses": {}}]}
    res = c("equip", st, "chest_heavy")
    assert res["state"] == st
    assert res["events"] == [{"type": "invalid", "action": "equip", "reason": "over budget"}]
    # same swap is allowed without a difficulty
    free = c("new_run", 5)
    free["bag"] = {"items": [dict(st["bag"]["items"][0])]}
    assert c("equip", free, "chest_heavy")["state"]["player"]["parts"]["chest"]["id"] == "chest_heavy"


# ---- themed sets ---------------------------------------------------------------------


def test_check_build_reports_set_bonuses_at_2_4_6(c) -> None:
    scrap = dict(STARTER_IDS)
    tf = _brand_build("Trueflame")
    tiers = {t["parts"]: t for t in DATA["set_bonuses"]["brands"]["Trueflame"]}
    for n, pct in ((0, None), (2, tiers[2]["power_pct"]), (4, tiers[4]["power_pct"]), (6, tiers[6]["power_pct"])):
        build = dict(scrap)
        slots = SLOTS[:n] if n else []
        for s in slots:
            build[s] = tf[s]
        chk = c("check_build", build, None)
        if n < 2:
            assert not chk["bonuses"]
        else:
            assert len(chk["bonuses"]) == 1
            b = chk["bonuses"][0]
            assert b["brand"] == "Trueflame" and b["power_pct"] == pct and b["parts"] == n
            assert b["accuracy"] == tiers[n].get("accuracy", 0) and b["armor"] == tiers[n].get("armor", 0)
            assert b["text"] == tiers[n]["text"]


def test_set_bonus_changes_attack_damage(c) -> None:
    # Same seed -> identical foe. The 2-part tier is 1%, which rounds away on a small move, so
    # the check is the 4-part tier (3%) against a full body (15%) on one move, Cinder Jab.
    tiers = {t["parts"]: t["power_pct"] for t in DATA["set_bonuses"]["brands"]["Trueflame"]}
    assert tiers[6] > tiers[4] > tiers[2] > 0
    full = _brand_build("Trueflame")
    five = dict(full, head="head_basic")   # five Trueflame parts: the 4-part tier
    st_full = c("begin_fight", c("new_run", 5, {"build": full}))["state"]
    st_five = c("begin_fight", c("new_run", 5, {"build": five}))["state"]
    assert st_full["player"]["set_power_pct"] == tiers[6]
    assert st_five["player"]["set_power_pct"] == tiers[4]
    assert st_full["foe"]["parts"].keys() == st_five["foe"]["parts"].keys()
    # target the chest: jab*115% over limbs' 40 health caps the delta to 0; chest (45) shows it
    ra = next(r for r in c("list_targets", st_five, "cinder_jab") if r["target"] == "chest")
    rb = next(r for r in c("list_targets", st_full, "cinder_jab") if r["target"] == "chest")
    jab = next(m for m in DATA["moves"] if m["id"] == "cinder_jab")["power"]
    assert rb["part_damage"] - ra["part_damage"] == jab * (100 + tiers[6]) // 100 - jab * (100 + tiers[4]) // 100
    # and against no set at all: two Trueflame parts add 1% (44 -> 44) but still show in the creature
    two = dict(STARTER_IDS, left_arm="Trueflame_left_arm", right_arm="Trueflame_right_arm")
    st_two = c("begin_fight", c("new_run", 5, {"build": two}))["state"]
    assert st_two["player"]["set_power_pct"] == tiers[2]


def test_set_bonus_themes_use_existing_creature_numbers(c) -> None:
    # Icevault: armor lightens every hit taken; Quicksilver: accuracy raises every hit chance.
    ice = c("begin_fight", c("new_run", 5, {"build": _brand_build("Icevault")}))["state"]
    tier = DATA["set_bonuses"]["brands"]["Icevault"][-1]
    assert ice["player"]["armor_bonus"] == tier["armor"] > 0
    assert ice["player"]["set_power_pct"] == tier["power_pct"]
    plain = c("begin_fight", c("new_run", 5, {"build": dict(STARTER_IDS)}))["state"]
    assert plain["player"]["armor_bonus"] == 0 and plain["player"]["accuracy_bonus"] == 0
    qs = c("begin_fight", c("new_run", 5, {"build": _brand_build("Quicksilver")}))["state"]
    assert qs["player"]["accuracy_bonus"] == DATA["set_bonuses"]["brands"]["Quicksilver"][-1]["accuracy"] > 0


def test_each_brand_has_its_own_themed_set_bonuses() -> None:
    brands = DATA["set_bonuses"]["brands"]
    assert set(BRANDS) <= set(brands)
    kinds = {b: {k for t in brands[b] for k in ("power_pct", "accuracy", "armor") if t.get(k)} for b in BRANDS}
    assert "power_pct" in kinds["Trueflame"] and "armor" in kinds["Icevault"] and "accuracy" in kinds["Quicksilver"]
    assert len({tuple(sorted((k, v) for t in brands[b] for k, v in t.items() if k not in ("text", "parts")))
                for b in BRANDS}) == 3
    for b in BRANDS:
        assert [t["parts"] for t in brands[b]] == [2, 4, 6]
        assert all(t["text"] for t in brands[b])


# ---- foe generation stays on the scrap pool -------------------------------------------


def test_generate_foe_only_draws_scrap_parts(c) -> None:
    scrap = set(SCRAP_IDS)
    for seed in range(120):
        foe = c("generate_foe", {**c("new_run", 1), "seed": seed, "fight_no": seed % 7})
        for slot in SLOTS:
            assert foe["parts"][slot]["id"] in scrap


def test_brand_parts_never_appear_in_foes_over_many_seeds(c) -> None:
    brand_ids = {p["id"] for p in PARTS if p.get("brand")}
    st = c("new_run", 3)
    for i in range(60):
        foe = c("generate_foe", {**st, "seed": i * 37 + 5})
        assert not (brand_ids & {p["id"] for p in foe["parts"].values()})


# ---- seeded affordable-build search (slow) ----------------------------------------------


def _set_candidates(c, difficulty):
    """One set build per wave-1 brand within the difficulty's budget: the most brand
    parts that fit, the rest the cheapest scrap part of the slot; of the equal-sized
    ones, the dearest (first in slot order on a tie). Random sampling almost never
    draws a full brand set, so the ceilings screen these explicitly."""
    cheapest = {s: min((p for p in PARTS if p["slot"] == s and p.get("pool") == "scrap"),
                       key=lambda p: (_expected_cost(p), p["id"]))["id"]
                for s in SLOTS}
    out = {}
    for brand in BRANDS:
        for k in range(6, 0, -1):
            fits = []
            for slots in itertools.combinations(SLOTS, k):
                build = {s: (f"{brand}_{s}" if s in slots else cheapest[s]) for s in SLOTS}
                chk = c("check_build", build, difficulty)
                if chk["ok"]:
                    fits.append((chk["cost"], build))
            if fits:
                out[brand] = (k, max(fits, key=lambda f: f[0])[1])
                break
    return out


@pytest.mark.slow
def test_affordable_builds_stay_under_win_rate_ceilings(c) -> None:
    """Seeded search over affordable builds, two stages on shared fights.

    Every sampled build plays the same screening fights (cheap, noisy); the six
    highest then replay a longer shared set. Sharing the fights removes the
    luck of drawing easy seeds for one build and hard ones for another, and the
    longer replay keeps a fair build from tripping a ceiling by chance.
    """
    rng = random.Random(20261129)
    ceilings = {"easy": 90.0, "normal": 80.0, "hard": 70.0}
    by_slot = {s: [p["id"] for p in PARTS if p["slot"] == s] for s in SLOTS}
    screen = [rng.randrange(1, 2 ** 31 - 1) for _ in range(12)]
    confirm = screen + [rng.randrange(1, 2 ** 31 - 1) for _ in range(48)]

    def wins(build, seeds, difficulty):
        return sum(_play(c, seed, build, difficulty)["phase"] == "won" for seed in seeds)

    for difficulty, ceiling in ceilings.items():
        builds = []
        tries = 0
        while len(builds) < 24 and tries < 20000:
            tries += 1
            build = {s: rng.choice(by_slot[s]) for s in SLOTS}
            if c("check_build", build, difficulty)["ok"]:
                builds.append(build)
        assert len(builds) == 24
        ranked = sorted(builds, key=lambda b: -wins(b, screen, difficulty))
        sets = _set_candidates(c, difficulty)
        assert set(sets) == set(BRANDS), (difficulty, sets)
        if difficulty == "easy":
            assert all(k == 6 for k, _ in sets.values()), sets  # a full body fits the easy budget
        elif difficulty == "normal":
            assert all(k >= 4 for k, _ in sets.values()), sets  # a 4-part tier at least
        else:
            # the hard budget (85) is only a few points above the cheapest body: a single
            # brand part is all that fits, so hard has no set tier to reach
            assert all(k >= 1 for k, _ in sets.values()), sets
        # the six best random builds plus every brand-set candidate replay the longer set
        finalists = ranked[:6] + [b for _, b in (sets[x] for x in BRANDS)]
        worst = (0.0, None)
        for build in finalists:
            rate = 100.0 * wins(build, confirm, difficulty) / len(confirm)
            if build in [b for _, b in sets.values()]:
                print(f"  {difficulty} set build {_ids(build)}: {rate:.1f}%")
            if rate > worst[0]:
                worst = (rate, build)
        print(f"{difficulty}: sampled {len(builds)} affordable builds + {len(sets)} set builds, "
              f"worst greedy win rate {worst[0]:.1f}% (ceiling {ceiling}%) {worst[1]}")
        assert worst[0] <= ceiling, (difficulty, worst)
