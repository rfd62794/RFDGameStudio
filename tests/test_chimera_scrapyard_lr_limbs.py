"""test_chimera_scrapyard_lr_limbs.py — Scrapyard rules queue, slice rq-1:
arms and legs fit either side.

A part row's `slots` lists every slot it can be worn in: heads and chests their
own one slot, arms either arm slot, legs either leg slot. check_build, build_cost
and new_run accept a class-compatible slot and refuse others ("wrong slot");
equip takes an optional target slot on the same rule. Two of the same part fill
both sides only when two are owned (a build spec declares what is owned; equip
takes the second copy out of the bag). A move follows the side worn, so the
first usable copy answers when two worn parts share a move id.
"""

import copy
import sys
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
SLOTS = ["head", "chest", "left_arm", "right_arm", "left_leg", "right_leg"]
ARM_SIDES = ["left_arm", "right_arm"]
LEG_SIDES = ["left_leg", "right_leg"]
STARTER_IDS = {
    "head": "head_basic", "chest": "chest_basic",
    "left_arm": "arm_basic", "right_arm": "arm_pile",
    "left_leg": "leg_basic", "right_leg": "leg_sprint",
}


@pytest.fixture(scope="module")
def session():
    return load_game("chimera_scrapyard", seed=42)


@pytest.fixture(scope="module")
def c(session):
    return session.executor.call


def _bagged(part_id):
    """A bagged copy of a part, as salvage would put it in the bag."""
    d = PART_DATA[part_id]
    p = {k: v for k, v in d.items() if k not in ("price", "description", "range")}
    p.update(health=d["health"], max_health=d["health"], is_destroyed=False,
             uses={m["id"]: m["uses"] for m in DATA["moves"] if m["part"] == part_id})
    return p


def _with_bag(state, *part_ids):
    st = copy.deepcopy(state)
    st["bag"] = {"items": [_bagged(pid) for pid in part_ids]}
    return st


def _destroy(state, slot):
    st = copy.deepcopy(state)
    st["player"]["parts"][slot]["health"] = 0
    st["player"]["parts"][slot]["is_destroyed"] = True
    return st


def _invalid(res, action):
    assert len(res["events"]) == 1 and res["events"][0]["type"] == "invalid"
    assert res["events"][0]["action"] == action
    return res["events"][0]["reason"]


# ---- data: every part row lists its allowed slots --------------------------------------


def test_every_part_row_lists_its_allowed_slots() -> None:
    for p in DATA["parts"]:
        allowed = p.get("slots")
        assert allowed, p["id"]
        assert p["slot"] in allowed, p["id"]
        assert all(s in SLOTS for s in allowed), p["id"]
        if p["slot"] in ARM_SIDES:
            assert allowed == ARM_SIDES, p["id"]
        elif p["slot"] in LEG_SIDES:
            assert allowed == LEG_SIDES, p["id"]
        else:
            assert allowed == [p["slot"]], p["id"]


# ---- check_build / build_cost on swapped sides -----------------------------------------


def test_check_build_accepts_swapped_sides(c) -> None:
    swapped = dict(STARTER_IDS, left_arm="arm_pile", right_arm="arm_basic",
                   left_leg="leg_sprint", right_leg="leg_basic")
    chk = c("check_build", swapped, "normal")
    assert chk["ok"] and chk["cost"] == c("build_cost", STARTER_IDS)
    # a brand arm or leg on the other side of its class
    mix = dict(STARTER_IDS, left_arm="Trueflame_right_arm", right_leg="Icevault_left_leg")
    assert c("check_build", mix, None)["ok"]


def test_check_build_refuses_a_slot_outside_the_class(c) -> None:
    assert c("check_build", dict(STARTER_IDS, head="arm_basic"), None)["reason"] == "wrong slot"
    assert c("check_build", dict(STARTER_IDS, left_arm="leg_basic"), None)["reason"] == "wrong slot"
    assert c("check_build", dict(STARTER_IDS, left_leg="arm_basic"), None)["reason"] == "wrong slot"
    assert c("check_build", dict(STARTER_IDS, chest="leg_sprint"), None)["reason"] == "wrong slot"
    assert c("check_build", dict(STARTER_IDS, arm="arm_basic"), None)["reason"] == "wrong slot"


def test_old_builds_and_refusals_are_unchanged(c) -> None:
    starter_list = [STARTER_IDS[s] for s in SLOTS]
    a = c("check_build", starter_list, "normal")
    b = c("check_build", dict(STARTER_IDS), "normal")
    assert a == b and a["ok"] and a["cap"] == 100
    assert c("build_cost", starter_list) == c("build_cost", dict(STARTER_IDS))
    assert c("check_build", ["nope"] * 6, None)["reason"] == "unknown part"
    assert c("check_build", starter_list[:5], None)["reason"] == "missing slot"
    dup_heads = list(starter_list)
    dup_heads[1] = dup_heads[0]
    assert c("check_build", dup_heads, None)["reason"] == "duplicate slot"
    with pytest.raises(Exception):
        c("new_run", 1, {"build": dict(STARTER_IDS, head="arm_pile")})


# ---- two of the same part ------------------------------------------------------------


def test_two_of_the_same_part_fills_both_sides(c) -> None:
    both = dict(STARTER_IDS, left_arm="arm_pile", right_arm="arm_pile")
    assert c("check_build", both, None)["ok"]
    st = c("new_run", 5, {"build": both})
    assert st["player"]["parts"]["left_arm"]["id"] == "arm_pile"
    assert st["player"]["parts"]["right_arm"]["id"] == "arm_pile"
    # the list form spills to the free side of the class
    st2 = c("new_run", 5, {"build": ["head_basic", "chest_basic", "arm_pile", "arm_pile",
                                     "leg_basic", "leg_sprint"]})
    assert st2["player"]["parts"]["left_arm"]["id"] == "arm_pile"
    assert st2["player"]["parts"]["right_arm"]["id"] == "arm_pile"


def test_three_copies_of_a_two_side_class_still_refuse(c) -> None:
    build = dict(STARTER_IDS, left_arm="arm_pile", right_arm="arm_pile", head="arm_pile")
    # an arm where a head goes is a wrong slot, not a slot count problem
    assert c("check_build", build, None)["reason"] == "wrong slot"
    listed = ["head_basic", "chest_basic", "arm_pile", "arm_pile", "arm_pile", "leg_basic"]
    # three arm_pile in a two-slot class: the third copy has no slot left, and the
    # refusal names exactly that (rq-3: fails on a wrong reason, not any refusal)
    assert c("check_build", listed, None)["reason"] == "duplicate slot"
    with pytest.raises(Exception, match="duplicate slot"):
        c("new_run", 5, {"build": listed})


# ---- equip onto either side ------------------------------------------------------------


def test_equip_swaps_a_part_onto_the_other_side(c) -> None:
    st = _with_bag(c("new_run", 5), "arm_grab")
    res = c("equip", st, "arm_grab", "right_arm")
    s = res["state"]
    assert s["player"]["parts"]["right_arm"]["id"] == "arm_grab"
    assert res["events"] == [{"type": "equip", "slot": "right_arm", "id": "arm_grab",
                              "replaced": "arm_pile"}]
    # the replaced part is bagged and keeps being its own self
    bag_ids = [it["id"] for it in s["bag"]["items"]]
    assert bag_ids == ["arm_pile"]
    assert st["player"]["parts"]["right_arm"]["id"] == "arm_pile"  # input untouched


def test_equip_without_a_slot_is_unchanged(c) -> None:
    st = _with_bag(c("new_run", 5), "arm_grab")
    s = c("equip", st, "arm_grab")["state"]
    assert s["player"]["parts"]["left_arm"]["id"] == "arm_grab"
    assert s["player"]["parts"]["right_arm"]["id"] == "arm_pile"


def test_equip_a_second_copy_to_wear_the_same_part_twice(c) -> None:
    st = _with_bag(c("new_run", 5), "arm_pile")
    s = c("equip", st, "arm_pile", "left_arm")["state"]
    assert s["player"]["parts"]["left_arm"]["id"] == "arm_pile"
    assert s["player"]["parts"]["right_arm"]["id"] == "arm_pile"
    assert [it["id"] for it in s["bag"]["items"]] == ["arm_basic"]
    # a third copy is not owned: the bag only held one
    res = c("equip", s, "arm_pile", "left_arm")
    assert _invalid(res, "equip") == "not in bag"


def test_equip_refuses_a_slot_outside_the_class(c) -> None:
    st = _with_bag(c("new_run", 5), "arm_grab", "leg_stomp")
    for slot in ("head", "chest", "left_leg", "right_leg", "arm", "nowhere"):
        res = c("equip", st, "arm_grab", slot)
        assert _invalid(res, "equip") == "wrong slot", slot
        assert res["state"] == st
    for slot in ("head", "chest", "left_arm", "right_arm"):
        res = c("equip", st, "leg_stomp", slot)
        assert _invalid(res, "equip") == "wrong slot", slot
    # a leg part does go to either leg slot
    assert c("equip", st, "leg_stomp", "right_leg")["state"]["player"]["parts"]["right_leg"]["id"] == "leg_stomp"


def test_equip_other_side_respects_the_budget_cap(c) -> None:
    st = _with_bag(c("new_run", 5, {"difficulty": "hard"}), "arm_grab")
    res = c("equip", st, "arm_grab", "right_arm")
    assert _invalid(res, "equip") == "over budget"
    assert res["state"] == st


# ---- a move follows the side worn -------------------------------------------------------


def test_moves_report_the_side_the_part_is_worn_on(c) -> None:
    st = c("begin_fight", c("new_run", 5, {"build": dict(STARTER_IDS, left_arm="arm_pile",
                                                       right_arm="arm_basic")}))["state"]
    moves = {m["id"]: m for m in c("list_moves", st, "player")}
    assert moves["piston_slam"]["source_slot"] == "left_arm"
    assert moves["rake"]["source_slot"] == "right_arm"
    rows = c("list_targets", st, "piston_slam")
    assert any(r["allowed"] for r in rows)


def test_two_copies_first_usable_one_answers(c) -> None:
    both = dict(STARTER_IDS, left_arm="arm_pile", right_arm="arm_pile")
    st = c("begin_fight", c("new_run", 5, {"build": both}))["state"]
    # a foe that cannot act first: the player's move resolves before its counter
    for slot in ("left_leg", "right_leg"):
        st["foe"]["parts"][slot]["speed"] = 0
    # both copies list the move, one per side
    rows = [m for m in c("list_moves", st, "player") if m["id"] == "piston_slam"]
    assert [m["source_slot"] for m in rows] == ["left_arm", "right_arm"]
    # fire it once: the left copy spends the use
    target = next(r["target"] for r in c("list_targets", st, "piston_slam") if r["allowed"])
    res = c("take_turn", st, "piston_slam", target)
    assert not any(e["type"] == "invalid" for e in res["events"])
    s = res["state"]
    assert s["player"]["parts"]["left_arm"]["uses"]["piston_slam"] == 2
    assert s["player"]["parts"]["right_arm"]["uses"]["piston_slam"] == 3
    # destroy the left copy: the right one still answers for the shared move id
    s = _destroy(s, "left_arm")
    alive = [m for m in c("list_moves", s, "player") if m["id"] == "piston_slam" and m["usable"]]
    assert [m["source_slot"] for m in alive] == ["right_arm"]
    target = next(r["target"] for r in c("list_targets", s, "piston_slam") if r["allowed"])
    res = c("take_turn", s, "piston_slam", target)
    assert not any(e["type"] == "invalid" for e in res["events"])
    assert res["state"]["player"]["parts"]["right_arm"]["uses"]["piston_slam"] == 2


# ---- every runtime ------------------------------------------------------------------


def _runtime_caller(module):
    files = load_game_files("chimera_scrapyard")
    src = files.engine_source + "\n\n" + files.logic
    ex = Executor.__new__(Executor)
    ex._lua = module.LuaRuntime(unpack_returned_tuples=True)
    ex._lua.execute(src)
    return ex.call


def test_same_results_on_lua53_lua54_and_default(c) -> None:
    callers = [_runtime_caller(lupa.lua53), _runtime_caller(lupa.lua54), _runtime_caller(lupa), c]
    swapped = dict(STARTER_IDS, left_arm="arm_pile", right_arm="arm_basic",
                   left_leg="leg_sprint", right_leg="leg_basic")
    both = dict(STARTER_IDS, left_arm="arm_pile", right_arm="arm_pile")
    for f in callers:
        st = f("new_run", 5, {"build": swapped})
        st = _with_bag(st, "arm_grab")
        st = f("equip", st, "arm_grab", "right_arm")["state"]
        assert f("check_build", swapped, "easy") == callers[0]("check_build", swapped, "easy")
        assert f("check_build", both, None)["ok"]
        runs = f("new_run", 5, {"build": swapped})
        assert st["player"]["parts"]["right_arm"]["id"] == "arm_grab"
        assert runs == callers[0]("new_run", 5, {"build": swapped})
