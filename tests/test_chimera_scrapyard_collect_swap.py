"""test_chimera_scrapyard_collect_swap.py — Scrapyard rules queue, slice rq-3:
the calls the swap screens need, and the found-parts record.

list_bag rows carry each bagged part's allowed slots; compare(found, worn)
returns plain-number deltas (ids or part tables); swap is the swap screens'
verb — equip's rules, never in a fight; found_parts is the plain id record a
save can keep. Carried nits: new_run checks duplicate-part ownership through
opts.owned (two of the same part only if owned twice), and a part's `slot`
field is normalised to the slot it is worn in after a side swap.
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
BUDGET = DATA["build_budget"]
SLOTS = ["head", "chest", "left_arm", "right_arm", "left_leg", "right_leg"]
ARM_SIDES = ["left_arm", "right_arm"]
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


def _expected_cost(part):
    if "cost" in part:
        return part["cost"]
    w = BUDGET["weights"]
    return int(BUDGET["base"] + sum(
        part[k] * w[k] for k in ("health", "accuracy", "endurance", "power", "speed")) + 0.5)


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


def _won(c, seed=11):
    """A won fight whose foe has an intact left arm to salvage."""
    st = c("begin_fight", c("new_run", seed))["state"]
    st["foe"]["core"] = 0
    st["phase"] = "won"
    st["wins"] = 1
    st["foe"]["parts"]["left_arm"] = _bagged("arm_grab")
    return st


def _invalid(res, action):
    assert len(res["events"]) == 1 and res["events"][0]["type"] == "invalid"
    assert res["events"][0]["action"] == action
    return res["events"][0]["reason"]


# ---- list_bag ---------------------------------------------------------------------


def test_list_bag_rows_carry_allowed_slots_and_stats(c) -> None:
    st = _with_bag(c("new_run", 5), "arm_grab", "leg_stomp", "head_tactical",
                   "Trueflame_right_arm")
    rows = c("list_bag", st)
    assert [r["id"] for r in rows] == ["arm_grab", "leg_stomp", "head_tactical",
                                     "Trueflame_right_arm"]
    grab, stomp, visor, hammer = rows
    assert grab["slots"] == ARM_SIDES and grab["slot"] == "left_arm"
    assert stomp["slots"] == ["left_leg", "right_leg"] and stomp["slot"] == "left_leg"
    assert visor["slots"] == ["head"] and visor["slot"] == "head"
    assert hammer["slots"] == ARM_SIDES and hammer["brand"] == "Trueflame"
    for r in rows:
        d = PART_DATA[r["id"]]
        assert r["name"] == d["name"]
        assert r["health"] == r["max_health"] == d["health"]
        assert r["destroyed"] is False
        for k in ("accuracy", "endurance", "power", "speed"):
            assert r[k] == d[k], (r["id"], k)
        assert r["cost"] == _expected_cost(d), r["id"]
    assert not c("list_bag", c("new_run", 5))  # empty Lua table crosses as {}


def test_list_bag_reports_last_worn_slot_and_kept_damage(c) -> None:
    st = _with_bag(c("new_run", 5), "arm_pile")
    st = c("swap", st, "arm_pile", "left_arm")["state"]
    st["player"]["parts"]["left_arm"]["health"] = 7
    st = c("swap", st, "arm_basic", "left_arm")["state"]
    rows = c("list_bag", st)
    assert [r["id"] for r in rows] == ["arm_pile"]
    row = rows[0]
    assert row["slot"] == "left_arm" and row["health"] == 7
    assert row["max_health"] == PART_DATA["arm_pile"]["health"]
    # a destroyed part in the bag reports destroyed
    st["bag"]["items"][0]["health"] = 0
    assert c("list_bag", st)[0]["destroyed"] is True


def test_list_bag_reads_in_any_phase(c) -> None:
    st = _with_bag(c("new_run", 5), "arm_grab")
    fight = c("begin_fight", st)["state"]
    assert [r["id"] for r in c("list_bag", fight)] == ["arm_grab"]
    assert st["bag"]["items"] == _with_bag(c("new_run", 5), "arm_grab")["bag"]["items"]


# ---- compare ----------------------------------------------------------------------


def test_compare_returns_plain_number_deltas(c) -> None:
    d = c("compare", "arm_pile", "arm_basic")
    want = {k: PART_DATA["arm_pile"][k] - PART_DATA["arm_basic"][k]
            for k in ("health", "accuracy", "endurance", "power", "speed")}
    want["cost"] = _expected_cost(PART_DATA["arm_pile"]) - _expected_cost(PART_DATA["arm_basic"])
    assert d == want
    assert c("compare", "arm_basic", "arm_pile") == {k: -v for k, v in want.items()}
    assert c("compare", "arm_basic", "arm_basic") == {k: 0 for k in want}


def test_compare_accepts_part_tables_and_uses_max_health(c) -> None:
    found = dict(_bagged("arm_pile"), max_health=99, health=12)
    worn = _bagged("arm_grab")
    d = c("compare", found, worn)
    assert d["health"] == 99 - PART_DATA["arm_grab"]["health"]
    assert d["power"] == PART_DATA["arm_pile"]["power"] - PART_DATA["arm_grab"]["power"]
    # cost comes from the data rows, never a damaged current health
    damaged = dict(_bagged("arm_pile"), health=1)
    assert c("compare", damaged, "arm_basic")["cost"] == \
        c("compare", "arm_pile", "arm_basic")["cost"]


def test_compare_refuses_unknown_parts(c) -> None:
    assert c("compare", "nope", "arm_basic") == (None, "unknown part")
    assert c("compare", "arm_basic", "nope") == (None, "unknown part")
    assert c("compare", {"id": "nope"}, "arm_basic") == (None, "unknown part")
    assert c("compare", None, "arm_basic") == (None, "unknown part")


# ---- swap ---------------------------------------------------------------------------


def test_swap_moves_a_bagged_part_in_and_bags_the_replaced(c) -> None:
    st = _with_bag(c("new_run", 5), "arm_grab")
    res = c("swap", st, "arm_grab", "right_arm")
    s = res["state"]
    assert s["player"]["parts"]["right_arm"]["id"] == "arm_grab"
    assert res["events"] == [{"type": "swap", "slot": "right_arm", "id": "arm_grab",
                            "replaced": "arm_pile"}]
    assert [it["id"] for it in s["bag"]["items"]] == ["arm_pile"]
    assert st["player"]["parts"]["right_arm"]["id"] == "arm_pile"  # state in untouched


def test_swap_is_refused_during_a_fight_and_on_a_dead_run(c) -> None:
    fight = _with_bag(c("begin_fight", c("new_run", 5))["state"], "arm_grab")
    res = c("swap", fight, "arm_grab", "left_arm")
    assert _invalid(res, "swap") == "not between fights" and res["state"] == fight
    lost = dict(fight, phase="lost")
    res = c("swap", lost, "arm_grab", "left_arm")
    assert _invalid(res, "swap") == "not between fights" and res["state"] == lost


def test_swap_shares_equips_refusals_and_default_slot(c) -> None:
    st = _with_bag(c("new_run", 5), "arm_grab", "leg_stomp")
    assert _invalid(c("swap", st, "nope", "left_arm"), "swap") == "not in bag"
    for slot in ("head", "chest", "left_leg", "arm", "nowhere"):
        res = c("swap", st, "arm_grab", slot)
        assert _invalid(res, "swap") == "wrong slot" and res["state"] == st
    # no slot: the part's own (last-worn) slot, same as equip
    s = c("swap", st, "arm_grab")["state"]
    assert s["player"]["parts"]["left_arm"]["id"] == "arm_grab"
    # over budget on a difficulty run
    hard = _with_bag(c("new_run", 5, {"difficulty": "hard"}), "arm_grab")
    assert _invalid(c("swap", hard, "arm_grab", "right_arm"), "swap") == "over budget"
    # and wearing a second copy of the same part still takes one from the bag
    st = _with_bag(c("new_run", 5), "arm_pile")
    s = c("swap", st, "arm_pile", "left_arm")["state"]
    assert s["player"]["parts"]["left_arm"]["id"] == "arm_pile"
    assert [it["id"] for it in s["bag"]["items"]] == ["arm_basic"]
    assert _invalid(c("swap", s, "arm_pile", "left_arm"), "swap") == "not in bag"


# ---- the slot field is normalised after a side swap (carried nit b) --------------------


def test_worn_slot_is_normalised_on_build_and_swap(c) -> None:
    # arm_pile's data slot is right_arm; worn on the left it says left_arm
    st = c("new_run", 5, {"build": dict(STARTER_IDS, left_arm="arm_pile",
                                      right_arm="arm_basic")})
    assert st["player"]["parts"]["left_arm"]["slot"] == "left_arm"
    # the part that comes off carries its last-worn slot into the bag, and a
    # slot-less swap puts it back where it was
    st = _with_bag(st, "arm_grab")
    st = c("swap", st, "arm_grab", "left_arm")["state"]
    off = next(it for it in st["bag"]["items"] if it["id"] == "arm_pile")
    assert off["slot"] == "left_arm"
    st = c("swap", st, "arm_pile")["state"]
    assert st["player"]["parts"]["left_arm"]["id"] == "arm_pile"
    assert st["player"]["parts"]["left_arm"]["slot"] == "left_arm"


def test_equip_normalises_the_same_way(c) -> None:
    st = _with_bag(c("new_run", 5), "arm_grab")
    st = c("equip", st, "arm_grab", "right_arm")["state"]
    assert st["player"]["parts"]["right_arm"]["slot"] == "right_arm"
    off = next(it for it in st["bag"]["items"] if it["id"] == "arm_pile")
    assert off["slot"] == "right_arm"


# ---- found_parts (the save's plain record) ----------------------------------------------


def test_found_parts_records_every_part_ever_held(c) -> None:
    st = c("new_run", 5)
    assert c("found_parts", st) == [STARTER_IDS[s] for s in SLOTS]
    # parts put straight in the bag by a screen are not "found"; salvage notes them
    st = _won(c)
    res = c("salvage", st, "left_arm")
    got = c("found_parts", res["state"])
    assert got == [STARTER_IDS[s] for s in SLOTS] + ["arm_grab"]
    # the record only grows: swapping or fighting never removes an id
    st2 = c("equip", res["state"], "arm_grab")["state"]
    assert c("found_parts", st2) == got
    st3 = c("begin_fight", st2)["state"]
    assert c("found_parts", st3) == got
    # a copy, not the record itself
    got.append("nope")
    assert c("found_parts", res["state"]) == [STARTER_IDS[s] for s in SLOTS] + ["arm_grab"]


# ---- new_run checks duplicate-part ownership (carried nit a) ------------------------------


def test_two_of_the_same_part_needs_two_owned(c) -> None:
    both = dict(STARTER_IDS, left_arm="arm_pile", right_arm="arm_pile")
    starter = [STARTER_IDS[s] for s in SLOTS]
    owned = starter + ["arm_pile"]
    st = c("new_run", 5, {"build": both, "owned": owned})
    assert st["player"]["parts"]["right_arm"]["id"] == "arm_pile"
    assert c("found_parts", st) == list(dict.fromkeys(owned))
    # only one arm_pile owned: wearing two refuses
    with pytest.raises(Exception, match="part not owned"):
        c("new_run", 5, {"build": both, "owned": starter})
    # the starter build itself must be owned when owned is given
    with pytest.raises(Exception, match="part not owned"):
        c("new_run", 5, {"owned": ["arm_pile"] * 6})
    # an unknown owned id is refused by name
    with pytest.raises(Exception, match="unknown part"):
        c("new_run", 5, {"owned": ["nope"]})
    # without owned the build spec declares ownership, as before
    st = c("new_run", 5, {"build": both})
    assert st["player"]["parts"]["right_arm"]["id"] == "arm_pile"


# ---- every runtime ---------------------------------------------------------------------


def _runtime_caller(module):
    files = load_game_files("chimera_scrapyard")
    src = files.engine_source + "\n\n" + files.logic
    ex = Executor.__new__(Executor)
    ex._lua = module.LuaRuntime(unpack_returned_tuples=True)
    ex._lua.execute(src)
    return ex.call


def test_collect_and_swap_calls_match_on_lua53_lua54_and_default(c) -> None:
    callers = [_runtime_caller(lupa.lua53), _runtime_caller(lupa.lua54),
               _runtime_caller(lupa), c]
    swapped = dict(STARTER_IDS, left_arm="arm_pile", right_arm="arm_basic")
    for f in callers:
        st = f("new_run", 5, {"build": swapped})
        st = _with_bag(st, "arm_grab")
        st = f("swap", st, "arm_grab", "right_arm")["state"]
        assert f("list_bag", st) == callers[0]("list_bag", st)
        assert f("found_parts", st) == callers[0]("found_parts", st)
        assert f("compare", "arm_pile", "arm_basic") == \
            callers[0]("compare", "arm_pile", "arm_basic")
        assert f("compare", "nope", "arm_basic") == (None, "unknown part")
        res = f("swap", st, "arm_basic", "left_arm")
        assert res["state"]["player"]["parts"]["left_arm"]["id"] == "arm_basic"
