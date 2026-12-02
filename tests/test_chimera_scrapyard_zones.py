"""test_chimera_scrapyard_zones.py — Scrapyard demo 5: ladders (zones), enemy variants,
shown risk, entering a rung and repair between fights.

A zone is a ladder: its rungs are fights climbed from rung 1 to a final foe. Risk is the win
rate of the player's current mech against the final foe of the ladder over 200 seeded fights.
"""

import copy
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

import lupa
import lupa.lua53
import lupa.lua54
import pytest
import yaml

from studio.executor import Executor
from studio.loader import load_game_files
from studio.runtime import load_game

pytestmark = pytest.mark.chimera_scrapyard

ROOT = Path(__file__).parent.parent
GAME_DIR = ROOT / "games" / "chimera_scrapyard"
DATA = yaml.safe_load((GAME_DIR / "data.yaml").read_text(encoding="utf-8"))
PART_DATA = {p["id"]: p for p in DATA["parts"]}
ZONES = {z["id"]: z for z in DATA["zones"]}
ZONE_IDS = ["rust_yard", "cold_storage", "slag_row"]
SECRET_ZONE_IDS = ["relay_roost", "cold_cellar", "embers_attic"]
SLOTS = ["head", "chest", "left_arm", "right_arm", "left_leg", "right_leg"]
VARIANT_IDS = {"rusted", "standard", "plated", "overclocked"}
LABELS = {"Low": 75, "Moderate": 55, "High": 35, "Deadly": 0}
STAT_KEYS = ["health", "accuracy", "endurance", "power", "speed"]


@pytest.fixture(scope="module")
def session():
    return load_game("chimera_scrapyard", seed=42)


@pytest.fixture(scope="module")
def c(session):
    return session.executor.call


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


def _finish(c, state):
    while state["phase"] == "fight":
        action, target = _greedy(c, state)
        state = c("take_turn", state, action, target)["state"]
    return state


def _won_rung1(c, zone_id="rust_yard"):
    """A state that has won rung 1 of a zone, found by looking over seeds."""
    for seed in range(1, 60):
        st = c("enter_zone", c("new_run", seed), zone_id)["state"]
        st = _finish(c, st)
        if st["phase"] == "won":
            return st
    raise AssertionError("no seed won rung 1")


def _won_with_bag(c):
    """A won state whose bag holds one salvaged part."""
    st = _won_rung1(c)
    slot = c("fight_status", st)["salvageable"][0]
    st = c("salvage", st, slot)["state"]
    assert len(c("fight_status", st)["bag"]) == 1
    return st


def _damaged(c, st, slot, health):
    st = copy.deepcopy(st)
    st["player"]["parts"][slot]["health"] = health
    if health <= 0:
        st["player"]["parts"][slot]["is_destroyed"] = True
    return st


def _bag_count(st):
    return sum(it.get("quantity", 1) for it in (st["bag"]["items"] or []))


# ---- data ------------------------------------------------------------------------------------


def test_data_three_zones_three_types_four_variants() -> None:
    # three ordinary zones in road order; the rq-11 secret ladders sit apart
    # (flagged `secret`, one per act, never on the road list)
    assert [z["id"] for z in DATA["zones"] if not z.get("secret")] == ZONE_IDS
    assert [z["id"] for z in DATA["zones"] if z.get("secret")] == SECRET_ZONE_IDS
    assert set(DATA["zone_types"]) == {"salvage_yard", "brand_territory", "stronghold"}
    assert set(DATA["variants"]) == VARIANT_IDS
    assert {z["id"]: z["type"] for z in DATA["zones"]} == {
        "rust_yard": "salvage_yard", "cold_storage": "brand_territory",
        "slag_row": "stronghold", "relay_roost": "stronghold",
        "cold_cellar": "stronghold", "embers_attic": "stronghold"}
    assert [ZONES[z]["rungs"] for z in ZONE_IDS] == [4, 7, 10]
    assert [ZONES[z]["final"]["brand"] for z in ZONE_IDS] == ["Quicksilver", "Icevault", "Trueflame"]
    for z in DATA["zones"]:
        assert set(z["variants"]) <= VARIANT_IDS and all(w > 0 for w in z["variants"].values())
        assert z["type"] in DATA["zone_types"]
        assert z["final"]["variant"] in VARIANT_IDS
    for v in DATA["variants"].values():
        assert {"health_pct", "accuracy_bonus", "armor_bonus", "power_pct", "core_pct"} <= set(v)
    assert "skills" not in str(DATA["variants"])


def test_systems_yaml_appends_zones_lua_after_logic() -> None:
    sy = yaml.safe_load((GAME_DIR / "systems.yaml").read_text(encoding="utf-8"))
<<<<<<< HEAD
    assert sy["lua_files"] == ["content.lua", "logic.lua", "zones.lua", "talks.lua", "dialogue.lua",
                            "story_path.lua"]
=======
    assert sy["lua_files"] == ["content.lua", "logic.lua", "zones.lua",
                               "record.lua", "secrets.lua", "talks.lua", "dialogue.lua"]
>>>>>>> origin/main
    names = {f for s in sy["systems"] for f in s["functions"]}
    assert {"list_zones", "rung_foe", "enter_zone", "repair", "assess_zone",
            "assess_begin", "assess_step", "ladder_check"} <= names


# ---- list_zones ---------------------------------------------------------------------------------


def test_list_zones_rows(c) -> None:
    rows = c("list_zones", c("new_run", 1))
    assert [r["id"] for r in rows] == ZONE_IDS
    for r in rows:
        z = ZONES[r["id"]]
        assert r["name"] == z["name"] and r["type"] == z["type"]
        assert r["description"] and r["theme"] == z["theme"]
        assert r["rungs"] == z["rungs"] and len(r["strengths"]) == r["rungs"]
        assert r["climb"] == 1
        brand = z["final"]["brand"]
        assert r["top"] == {"brand": brand, "variant": z["final"]["variant"]}
        assert [s["slot"] for s in r["salvage"]] == SLOTS
        assert all(s["id"] == f"{brand}_{s['slot']}" for s in r["salvage"])
        assert all(s["name"] == PART_DATA[s["id"]]["name"] for s in r["salvage"])


# ---- ladder validity -------------------------------------------------------------------------------


def test_ladder_strength_rises_rung_to_rung_and_no_ties(c) -> None:
    for zid in ZONE_IDS:
        chk = c("ladder_check", zid)
        assert chk["ok"] and chk["strict"] and chk["rungs"] == ZONES[zid]["rungs"]
        s = chk["strengths"]
        assert len(s) == chk["rungs"]
        assert all(b > a for a, b in zip(s, s[1:])), s


def test_ladder_check_refuses_falling_or_tied_strength(c) -> None:
    bad = {"id": "bad", "rungs": 4, "scale": {"start": 100, "top": 100}}
    chk = c("ladder_check", bad)
    assert chk["ok"] and not chk["strict"]  # tied rungs are legal but flagged
    falling = {"id": "bad", "rungs": 4, "scale": {"start": 120, "top": 90}}
    chk = c("ladder_check", falling)
    assert not chk["ok"] and "falls" in chk["reason"]
    assert not c("ladder_check", {"id": "none", "rungs": 0, "scale": {"start": 1, "top": 1}})["ok"]
    assert c("ladder_check", "no_such_zone")["ok"] is False


# ---- foes ------------------------------------------------------------------------------------------------


def test_rung_foe_is_deterministic_and_leaves_state_alone(c) -> None:
    st = c("new_run", 77)
    before = copy.deepcopy(st)
    for zid in ZONE_IDS:
        for rung in range(1, ZONES[zid]["rungs"] + 1):
            a, b = c("rung_foe", st, zid, rung), c("rung_foe", st, zid, rung)
            assert a == b
            assert a["zone_id"] == zid and a["rung"] == rung
            assert a["final"] == (rung == ZONES[zid]["rungs"])
    assert st == before
    assert c("rung_foe", c("new_run", 78), "rust_yard", 1) != c("rung_foe", st, "rust_yard", 1) or \
        c("rung_foe", c("new_run", 79), "rust_yard", 1) != c("rung_foe", st, "rust_yard", 1)
    # the foe does not depend on the fight counter: a ladder never changes under the player
    later = copy.deepcopy(st)
    later["fight_no"] = 9
    assert c("rung_foe", later, "cold_storage", 3) == c("rung_foe", st, "cold_storage", 3)


def test_rung_foe_refuses_unknown_zone_and_rung(c) -> None:
    st = c("new_run", 1)
    assert c("rung_foe", st, "nowhere", 1)["error"] == "unknown zone"
    assert c("rung_foe", st, "rust_yard", 0)["error"] == "unknown rung"
    assert c("rung_foe", st, "rust_yard", 5)["error"] == "unknown rung"
    assert c("rung_foe", st, "rust_yard", 1.5)["error"] == "unknown rung"
    assert c("generate_foe", st, "nowhere")["error"] == "unknown zone"


def test_top_rung_is_a_full_body_of_the_final_brand_and_variant(c) -> None:
    for zid in ZONE_IDS:
        z = ZONES[zid]
        for seed in (1, 2, 3):
            foe = c("rung_foe", c("new_run", seed), zid, z["rungs"])
            assert foe["variant"] == z["final"]["variant"]
            for slot in SLOTS:
                assert foe["parts"][slot]["id"] == f"{z['final']['brand']}_{slot}"


def test_lower_rungs_draw_from_the_zone_pools_and_roll_scrap_stats(c) -> None:
    seen_pools = {zid: set() for zid in ZONE_IDS}
    for zid in ZONE_IDS:
        z = ZONES[zid]
        allowed = {p["pool"] for p in z["pools"]}
        for seed in range(1, 25):
            st = c("new_run", seed)
            for rung in range(1, z["rungs"]):
                foe = c("rung_foe", st, zid, rung)
                for slot in SLOTS:
                    p = foe["parts"][slot]
                    d = PART_DATA[p["id"]]
                    assert d["slot"] == slot and d["pool"] in allowed
                    seen_pools[zid].add(d["pool"])
                    if d["pool"] == "scrap":
                        for k in ("accuracy", "endurance", "power", "speed"):
                            lo, hi = d["range"][k]
                            assert lo <= p[k] <= hi, (p["id"], k, p[k])
                        lo, hi = d["range"]["health"]
                        # variant and rung scale change health; the roll itself stays in range
                        v = DATA["variants"][foe["variant"]]["health_pct"]
                        scale = foe["scale_pct"]
                        assert p["max_health"] >= max(1, lo * v * scale // 10000)
                        assert p["max_health"] <= hi * v * scale // 10000 + 1
                    assert p["health"] == p["max_health"]
    for zid in ZONE_IDS:
        assert seen_pools[zid] == {p["pool"] for p in ZONES[zid]["pools"]}


def test_every_variant_and_every_brand_can_appear(c) -> None:
    variants, brands = set(), set()
    for seed in range(1, 40):
        st = c("new_run", seed)
        for zid in ZONE_IDS:
            for rung in range(1, ZONES[zid]["rungs"] + 1):
                foe = c("rung_foe", st, zid, rung)
                variants.add(foe["variant"])
                for slot in SLOTS:
                    b = PART_DATA[foe["parts"][slot]["id"]].get("brand")
                    brands.add(b)
    assert variants == VARIANT_IDS
    assert brands == {None, "Quicksilver", "Icevault", "Trueflame"}


def test_variants_change_the_foe_as_data_says(c) -> None:
    for seed in range(1, 40):
        st = c("new_run", seed)
        for zid in ZONE_IDS:
            for rung in range(1, ZONES[zid]["rungs"] + 1):
                foe = c("rung_foe", st, zid, rung)
                v = DATA["variants"][foe["variant"]]
                assert foe["accuracy_bonus"] == v["accuracy_bonus"]
                assert foe["armor_bonus"] == v["armor_bonus"]
                assert foe["power_bonus_pct"] == (v["power_pct"] - 100) + (foe["scale_pct"] - 100)
                core_max = (60 + foe["parts"]["chest"]["endurance"]) * v["core_pct"] // 100
                assert foe["core_max"] == core_max and foe["core"] == core_max
                for slot in SLOTS:
                    d = PART_DATA[foe["parts"][slot]["id"]]
                    if "range" not in d:
                        base_hp = DATA.get("foe_parts", {}).get(d["id"], {}).get("health", d["health"])
                        exp = max(1, base_hp * v["health_pct"] * foe["scale_pct"] // 10000)
                        assert foe["parts"][slot]["max_health"] == exp


def test_generate_foe_without_zone_is_the_classic_foe(c) -> None:
    st = c("new_run", 5)
    assert c("generate_foe", st) == c("generate_foe", st, None)
    foe = c("generate_foe", st)
    assert "zone_id" not in foe and "variant" not in foe
    assert c("generate_foe", st, "rust_yard") == c("rung_foe", st, "rust_yard", 1)


def test_rung_difficulty_rises_for_the_starter_mech(c) -> None:
    """Top rung beats the bottom rung over a sample, per ladder (measured, not a promise per rung)."""
    st = c("new_run", 7)
    for zid in ZONE_IDS:
        rate = lambda r: sum(c("assess_fight", st, zid, k, r)["won"] for k in range(1, 101))
        assert rate(ZONES[zid]["rungs"]) < rate(1), zid


# ---- entering a zone -----------------------------------------------------------------------------------------


def test_enter_zone_starts_rung_one_and_keeps_damage(c) -> None:
    st = _damaged(c, c("new_run", 3), "left_arm", 12)
    res = c("enter_zone", st, "cold_storage")
    s = res["state"]
    assert s["phase"] == "fight" and s["fight_no"] == 1 and s["turn_no"] == 0
    assert s["ladder"] == {"zone_id": "cold_storage", "rung": 1, "rungs": 7, "final": False}
    ev = res["events"][0]
    assert ev["type"] == "fight_begin" and ev["zone_id"] == "cold_storage" and ev["rung"] == 1
    assert s["player"]["parts"]["left_arm"]["health"] == 12
    assert s["player"]["core"] == s["player"]["core_max"]
    assert s["foe"] == c("rung_foe", st, "cold_storage", 1)
    assert st["phase"] == "idle" and "ladder" not in st  # the input state is untouched


def test_enter_zone_destroyed_chest_starts_exposed(c) -> None:
    st = _damaged(c, c("new_run", 3), "chest", 0)
    s = c("enter_zone", st, "rust_yard")["state"]
    assert s["player"]["exposed"] is True
    assert s["player"]["parts"]["chest"]["health"] == 0


def test_enter_zone_refusals(c) -> None:
    st = c("new_run", 1)
    for res, why in (
        (c("enter_zone", st, "nowhere"), "unknown zone"),
        (c("enter_zone", st, None), "unknown zone"),
        (c("enter_zone", c("enter_zone", st, "rust_yard")["state"], "rust_yard"), "fight in progress"),
    ):
        assert res["events"] == [{"type": "invalid", "action": "enter_zone", "reason": why}]
    lost = copy.deepcopy(st)
    lost["phase"] = "lost"
    res = c("enter_zone", lost, "rust_yard")
    assert res["events"][0]["reason"] == "run is over" and res["state"] == lost


def test_climbing_the_ladder(c) -> None:
    won = _won_rung1(c)
    assert won["ladder"]["rung"] == 1
    nxt = c("enter_zone", won, "rust_yard")["state"]
    assert nxt["ladder"]["rung"] == 2 and nxt["foe"]["rung"] == 2
    assert c("list_zones", won)[0]["climb"] == 2
    # the damage the fight left stays
    assert nxt["player"]["parts"] == c("enter_zone", won, "rust_yard")["state"]["player"]["parts"]
    top = copy.deepcopy(won)
    top["ladder"]["rung"] = 3
    s = c("enter_zone", top, "rust_yard")["state"]
    assert s["ladder"]["rung"] == 4 and s["ladder"]["final"] is True and s["foe"]["final"] is True
    done = copy.deepcopy(won)
    done["ladder"]["rung"] = 4
    assert c("enter_zone", done, "rust_yard")["state"]["ladder"]["rung"] == 1
    # another zone starts at its own rung 1
    assert c("enter_zone", won, "slag_row")["state"]["ladder"] == {
        "zone_id": "slag_row", "rung": 1, "rungs": 10, "final": False}


def test_default_begin_fight_still_repairs(c) -> None:
    st = _damaged(c, c("new_run", 3), "left_arm", 12)
    s = c("begin_fight", st)["state"]
    assert s["player"]["parts"]["left_arm"]["health"] == s["player"]["parts"]["left_arm"]["max_health"]
    assert "ladder" not in s
    won = _won_rung1(c)
    assert "ladder" not in c("begin_fight", won)["state"]


# ---- repair -------------------------------------------------------------------------------------------------------


def test_repair_spends_exactly_one_part_and_restores_health(c) -> None:
    st = _damaged(c, _won_with_bag(c), "head", 5)
    spent = c("fight_status", st)["bag"][0]
    res = c("repair", st, spent, "head")
    s = res["state"]
    head = st["player"]["parts"]["head"]
    amount = max(1, head["max_health"] * DATA["zone_rules"]["repair_pct"] // 100)
    assert s["player"]["parts"]["head"]["health"] == min(head["max_health"], 5 + amount)
    assert res["events"] == [{"type": "repair", "slot": "head", "spent": spent,
                              "amount": s["player"]["parts"]["head"]["health"] - 5,
                              "health": s["player"]["parts"]["head"]["health"]}]
    assert not c("fight_status", s)["bag"]  # an empty Lua table comes back as {}
    assert _bag_count(st) == 1  # the input state is untouched
    # nothing else changed
    s2, st2 = copy.deepcopy(s), copy.deepcopy(st)
    for x in (s2, st2):
        x["bag"] = None
        x["player"]["parts"]["head"] = None
    assert s2 == st2


def test_repair_is_never_free_and_refuses_every_other_case(c) -> None:
    st = _damaged(c, _won_with_bag(c), "head", 5)
    spent = c("fight_status", st)["bag"][0]

    def why(state, *args):
        res = c("repair", state, *args)
        assert res["state"] == state
        assert len(res["events"]) == 1 and res["events"][0]["type"] == "invalid"
        assert res["events"][0]["action"] == "repair"
        return res["events"][0]["reason"]

    empty = c("new_run", 3)
    empty = _damaged(c, empty, "head", 5)
    assert why(empty, "arm_basic", "head") == "fitted part cannot pay for itself"
    assert why(empty, "no_such_part", "head") == "not in bag"
    assert why(empty, None, "head") == "not in bag"
    assert why(st, spent, "nowhere") == "invalid slot"
    assert why(st, spent, None) == "invalid slot"
    assert why(st, spent, "chest") == "not damaged"
    assert why(_damaged(c, st, "head", 0), spent, "head") == "part destroyed"
    mid = c("enter_zone", st, "rust_yard")["state"]
    assert why(mid, spent, "head") == "not between fights"
    lost = copy.deepcopy(st)
    lost["phase"] = "lost"
    assert why(lost, spent, "head") == "not between fights"
    # a fitted part cannot pay for itself even when a damaged one is named
    assert why(st, st["player"]["parts"]["head"]["id"], "head") in (
        "fitted part cannot pay for itself", "not in bag")


def test_repair_cannot_overheal_and_a_salvaged_part_keeps_its_stats(c) -> None:
    st = _won_with_bag(c)
    slot = st["salvaged_slot"]
    foe_part = st["foe"]["parts"][slot]
    bagged = st["bag"]["items"][0]
    for k in STAT_KEYS + ["max_health"]:
        assert bagged[k] == foe_part[k], k  # rolled stats and variant health kept
    st = _damaged(c, st, "head", st["player"]["parts"]["head"]["max_health"] - 1)
    s = c("repair", st, bagged["id"], "head")["state"]
    assert s["player"]["parts"]["head"]["health"] == s["player"]["parts"]["head"]["max_health"]


# ---- assessment ---------------------------------------------------------------------------------------------------------


def test_assess_zone_shape_labels_and_order_for_the_starter(c) -> None:
    st = c("new_run", 7)
    res = {z: c("assess_zone", st, z) for z in ZONE_IDS}
    for zid, r in res.items():
        assert r["zone_id"] == zid and r["fights"] == 200 and r["rungs"] == ZONES[zid]["rungs"]
        assert 0 <= r["win_percent"] <= 100 and r["wins"] == r["win_percent"] * 2 or \
            r["wins"] * 100 // 200 == r["win_percent"]
        exp = next(n for n, lo in LABELS.items() if r["win_percent"] >= lo)
        assert r["label"] == exp
        assert r["reason"].startswith("Weakest slot: ")
        assert r["turns_total"] > 0
    assert [res[z]["label"] for z in ZONE_IDS] == ["Low", "Moderate", "High"]
    assert res["rust_yard"]["win_percent"] > res["cold_storage"]["win_percent"] > res["slag_row"]["win_percent"]


def test_label_thresholds_come_from_the_data() -> None:
    assert [(r["label"], r["min_win"]) for r in DATA["zone_rules"]["labels"]] == [
        ("Low", 75), ("Moderate", 55), ("High", 35), ("Deadly", 0)]
    assert DATA["zone_rules"]["assess_fights"] == 200


def test_assess_is_repeatable_and_changes_neither_state_nor_seed_sequence(session, c) -> None:
    st = c("new_run", 21)
    before = copy.deepcopy(st)
    a = c("assess_zone", st, "cold_storage")
    b = c("assess_zone", st, "cold_storage")
    assert a == b
    assert st == before
    # the seed sequence: the next fight is the same with or without an assessment in between
    plain = c("enter_zone", c("new_run", 21), "cold_storage")
    watched = c("enter_zone", st, "cold_storage")
    assert plain == watched
    first = c("begin_fight", c("new_run", 21))
    for zid in ZONE_IDS:
        c("assess_zone", st, zid)
    assert c("begin_fight", st) == first
    # the Lua tables themselves are not written to
    ex = session.executor
    lua_state = ex._to_lua(st)
    ser = ex._lua.eval("""(function()
      local ser
      ser = function(x)
        if type(x) ~= "table" then return type(x) .. ":" .. tostring(x) end
        local keys = {}
        for k in pairs(x) do keys[#keys + 1] = k end
        table.sort(keys, function(p, q) return tostring(p) < tostring(q) end)
        local out = {}
        for _, k in ipairs(keys) do out[#out + 1] = tostring(k) .. "=" .. ser(x[k]) end
        return "{" .. table.concat(out, ",") .. "}"
      end
      return ser end)()""")
    snap = ser(lua_state)
    ex._lua.globals()["assess_zone"](lua_state, "slag_row")
    assert ser(lua_state) == snap


def test_stepped_assessment_equals_one_call(c) -> None:
    st = c("new_run", 33)
    st = _damaged(c, st, "right_leg", 10)
    for zid in ZONE_IDS:
        one = c("assess_zone", st, zid)
        for chunk in (1, 7, 64, 500):
            job = c("assess_begin", st, zid)
            assert job["done"] is False and "result" not in job and job["next"] == 1
            steps = 0
            while not job["done"]:
                before = job["next"]
                job = c("assess_step", job, chunk)
                assert job["next"] > before
                steps += 1
                assert steps <= 200
            assert job["result"] == one, (zid, chunk)
            assert steps == -(-200 // chunk)
        # a done job stays done and the same
        assert c("assess_step", job, 5)["result"] == one
        # a zero step changes nothing
        j0 = c("assess_begin", st, zid)
        assert c("assess_step", j0, 0) == j0


def test_assess_refusals(c) -> None:
    st = c("new_run", 1)
    for res in (c("assess_zone", st, "nowhere"), c("assess_begin", st, "nowhere"),
                c("assess_zone", st, None)):
        assert res["events"] == [{"type": "invalid", "action": res["events"][0]["action"],
                                  "reason": "unknown zone"}]
        assert res["state"] == st
    bad = c("assess_step", {"zone_id": "rust_yard"}, 3)
    assert bad["events"][0]["reason"] == "not an assessment job"
    assert c("assess_step", {"zone_id": "x", "player": {}}, 3)["events"][0]["action"] == "assess_step"
    assert c("assess_fight", st, "nowhere", 1)["events"][0]["reason"] == "unknown zone"
    assert c("assess_fight", st, "rust_yard", 1, 9)["events"][0]["reason"] == "unknown rung"


def test_simulation_gives_the_same_winners_as_take_turn(c) -> None:
    """The assessment's fast path and the public take_turn play identical fights."""
    st = c("new_run", 9)
    for zid in ZONE_IDS:
        rungs = ZONES[zid]["rungs"]
        for rung in (1, rungs):
            for k in range(1, 7):
                sim = c("assess_fight", st, zid, k, rung)
                run = copy.deepcopy(st)
                run["seed"] = sim["seed"]
                s = c("enter_zone", run, zid)["state"]
                s["foe"] = c("rung_foe", run, zid, rung)
                s["ladder"]["rung"] = rung
                s = _finish(c, s)
                assert (s["phase"] == "won") == sim["won"], (zid, rung, k)
                assert s["turn_no"] == sim["turns"], (zid, rung, k)
                assert s["result_reason"] == sim["reason"]


def test_risk_rises_with_damage_and_falls_with_a_better_part(c) -> None:
    st = c("new_run", 7)
    base = c("assess_zone", st, "cold_storage")["win_percent"]
    worse = _damaged(c, _damaged(c, st, "chest", 0), "right_arm", 0)
    hurt = c("assess_zone", worse, "cold_storage")
    assert hurt["win_percent"] < base
    assert hurt["reason"].startswith("Weakest slot: ") and "destroyed" in hurt["reason"]
    mid = c("assess_zone", _damaged(c, st, "head", 8), "cold_storage")
    assert "head" in mid["reason"] and "8 of 30" in mid["reason"]
    # fit a better part: an Icevault leg in place of the Salvage Leg
    better = copy.deepcopy(st)
    d = PART_DATA["Icevault_left_leg"]
    part = {k: v for k, v in d.items() if k not in ("price", "description", "cost")}
    part.update(max_health=d["health"], is_destroyed=False, uses={})
    better["player"]["parts"]["left_leg"] = part
    for zid in ZONE_IDS:  # measured: higher in all three ladders for the starter mech
        assert c("assess_zone", better, zid)["win_percent"] > c("assess_zone", st, zid)["win_percent"], zid
    # and a mech worn to half health is no safer than a whole one in any zone
    # (single-part grazes land inside the ~3-point state-to-state noise of the
    # simulated win%; half health across the board sits far below it)
    worn = copy.deepcopy(st)
    for slot, p in worn["player"]["parts"].items():
        p["health"] = p["max_health"] // 2
    for zid in ZONE_IDS:
        assert c("assess_zone", worn, zid)["win_percent"] <= \
            c("assess_zone", st, zid)["win_percent"]


# ---- every runtime, and speed -----------------------------------------------------------------------------------------------


def _runtime_caller(module):
    files = load_game_files("chimera_scrapyard")
    src = files.engine_source + "\n\n" + files.logic
    ex = Executor.__new__(Executor)
    ex._lua = module.LuaRuntime(unpack_returned_tuples=True)
    ex._lua.execute(src)
    return ex.call


def test_same_foe_and_assessment_on_lua53_lua54_and_default(c) -> None:
    callers = [_runtime_caller(lupa.lua53), _runtime_caller(lupa.lua54), _runtime_caller(lupa), c]
    st = callers[0]("new_run", 12)
    foes = [[f("rung_foe", st, "cold_storage", r) for r in (1, 4, 7)] for f in callers]
    assert foes[0] == foes[1] == foes[2] == foes[3]
    assess = [{z: f("assess_zone", st, z) for z in ZONE_IDS} for f in callers]
    assert assess[0] == assess[1] == assess[2] == assess[3]
    gen = [f("generate_foe", st, "slag_row") for f in callers]
    assert gen[0] == gen[1] == gen[2]


def test_assessing_all_three_zones_time_is_reported(c, capsys) -> None:
    """Measured, not enforced here: the figure goes to the pull request. See the directive's stop rule."""
    st = c("new_run", 7)
    best = None
    for _ in range(2):
        t = time.perf_counter()
        for zid in ZONE_IDS:
            c("assess_zone", st, zid)
        el = time.perf_counter() - t
        best = el if best is None else min(best, el)
    with capsys.disabled():
        print(f"\nassess 3 zones x 200 fights: {best:.2f} s")
    assert best > 0


# ---- the shipped ladders do not move (directive 5 baseline) ---------------------------------


def test_ladders_and_starter_risk_are_unchanged_from_the_shipped_baseline(c) -> None:
    """Every rung foe (parts, stats, core, variant bonuses) for three seeds, the rung strengths
    and the starter's win percent per zone, recorded from the demo 5 build (9a9758da). A balance
    pass on the player's brand parts or sets must not move them: foe_parts keeps the foes' own
    numbers. rq-2 basics deliberately lifted the starter's win7 (fights no longer stall into
    Ram flailing); rq-2b brand signature +10 deliberately lowered it (the rung-top bodies hit
    harder with the same tuned moves) — labels stayed Low/Moderate/High; the foe numbers above
    it are all unchanged."""
    import json

    base = json.loads((ROOT / "tests" / "fixtures" / "chimera_scrapyard_ladder_baseline.json")
                      .read_text(encoding="utf-8"))
    assert base["win7"] == {"rust_yard": 79, "cold_storage": 66, "slag_row": 39}
    for zid in ZONE_IDS:
        assert c("ladder_check", zid)["strengths"] == base["strengths"][zid]
    for key, want in base.items():
        if "/" not in key:
            continue
        seed, zid, rung = key.split("/")
        f = c("rung_foe", c("new_run", int(seed)), zid, int(rung))
        got = {
            "parts": {s: {k: p[k] for k in ("id", "health", "max_health", "accuracy", "endurance",
                                            "power", "speed")} for s, p in f["parts"].items()},
            "core_max": f["core_max"], "pb": f["power_bonus_pct"], "sp": f["set_power_pct"],
            "ab": f["accuracy_bonus"], "ar": f["armor_bonus"], "variant": f["variant"],
            "scale": f["scale_pct"],
        }
        assert got == want, key
    st = c("new_run", 7)
    assert {z: c("assess_zone", st, z)["win_percent"] for z in ZONE_IDS} == base["win7"]
