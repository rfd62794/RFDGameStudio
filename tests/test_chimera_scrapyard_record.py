"""test_chimera_scrapyard_record.py — Scrapyard rules queue, slice rq-10:
the lasting collection record.

The record is save v1 kind `record` (shape.lua at version 4): sets
discovered/collected/met/freed/open/cleared/stages/held/set_clears (id ->
true), the `found` ledger (id -> first-seen position — every part the
player ever held, in order; held is collected) and the scrap wallet.
`set_clears` ("<zone>:<Brand>" -> true) is rq-11's fact: a road cleared
wearing a full brand set. The record only grows; record_merge unions it
across runs and saves. record_get is what a host packs and
record_from_run folds a finished or fallen run into it; list_parts /
list_characters / area_states / unlock_check / record_progress feed the
collection screens. The frozen samples record/v1.save (the laptop's
shape), record/v2.save, record/v3.save and record/v4.save are pinned byte
for byte and the older ones walk forward through the crosswalks. `freed`
is a record state only — slice rq-16 owns setting it in play.
"""

import copy
import json
import random
import sys
from pathlib import Path
from types import SimpleNamespace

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
CHAR_DATA = yaml.safe_load(
    (GAME_DIR / "data" / "characters.yaml").read_text(encoding="utf-8"))
ZONES = {z["id"]: z for z in DATA["zones"]}
ZONE_IDS = ["rust_yard", "cold_storage", "slag_row"]
SLOTS = ["head", "chest", "left_arm", "right_arm", "left_leg", "right_leg"]
FIXTURE_DIR = ROOT / "tests" / "fixtures" / "save" / "scrapyard"
V1_RECORD_TEXT = (FIXTURE_DIR / "record" / "v1.save").read_text(encoding="utf-8")
V2_RECORD_TEXT = (FIXTURE_DIR / "record" / "v2.save").read_text(encoding="utf-8")
V3_RECORD_TEXT = (FIXTURE_DIR / "record" / "v3.save").read_text(encoding="utf-8")
V4_RECORD_TEXT = (FIXTURE_DIR / "record" / "v4.save").read_text(encoding="utf-8")

STARTER_IDS = {
    "arm_basic", "arm_pile", "chest_basic", "head_basic", "leg_basic", "leg_sprint",
}
SET_FIELDS = ["discovered", "collected", "met", "freed",
              "open", "cleared", "stages", "held", "set_clears"]


@pytest.fixture(scope="module")
def session():
    return load_game("chimera_scrapyard", seed=42)


@pytest.fixture(scope="module")
def c(session):
    return session.executor.call


@pytest.fixture(scope="module")
def save():
    """SCRAPYARD_SAVE loaded the way a host loads it: json + save + shape.
    `.api` is the table, `.lua` the runtime (for table_from on dict args)."""
    lua = lupa.LuaRuntime(unpack_returned_tuples=True)
    src = (ROOT / "engine" / "framework" / "json.lua").read_text(encoding="utf-8")
    src += "\n" + (ROOT / "engine" / "framework" / "save.lua").read_text(encoding="utf-8")
    src += "\n" + (GAME_DIR / "save" / "shape.lua").read_text(encoding="utf-8")
    lua.execute(src)
    return SimpleNamespace(api=lua.globals()["SCRAPYARD_SAVE"], lua=lua)


def _to_py(t):
    if hasattr(t, "items"):
        return {k: _to_py(v) for k, v in t.items()}
    if isinstance(t, (list, tuple)):
        return [_to_py(v) for v in t]
    return t


def _ordered(found):
    """The found ledger read as its ordered list: ids by (position, id)."""
    return sorted(found, key=lambda i: (found[i], i))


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


def _final_fight(c, seed=5, zone_id="rust_yard"):
    """A fight state on a zone's top rung (final foe, big character)."""
    st = c("new_run", seed)
    st["phase"] = "won"
    st["ladder"] = {"zone_id": zone_id, "rung": ZONES[zone_id]["rungs"] - 1,
                    "rungs": ZONES[zone_id]["rungs"], "final": False}
    res = c("enter_zone", st, zone_id)
    assert res["state"]["ladder"]["final"] is True
    return res["state"]


def _final_win(c, seed=5, zone_id="rust_yard"):
    """A state that has just won the top rung of a zone's ladder."""
    st = _final_fight(c, seed, zone_id)
    st["foe"]["core"] = 0
    action, target = _greedy(c, st)
    st = c("take_turn", st, action, target)["state"]
    assert st["phase"] == "won"
    return st


def _bagged(c, state, part_id):
    """Put one bagged copy of a part on a state, as salvage would hold it."""
    st = copy.deepcopy(state)
    d = {p["id"]: p for p in DATA["parts"]}[part_id]
    st["bag"] = {"items": [{k: v for k, v in d.items()
                           if k not in ("price", "description", "range", "pool")}]}
    st["bag"]["items"][0].update(health=d["health"], max_health=d["health"])
    return st


# ---- data: the record's content is real data -------------------------------------------------


def test_data_stages_and_characters_name_every_ladder_top() -> None:
    for z in DATA["zones"]:
        stages = z["stages"]
        if z.get("secret") is True:
            # each act's secret ladder holds its one secret stage (rq-11)
            assert len(stages) == 1 and stages[0].get("secret") is True
        else:
            assert len(stages) == 3 and len({s["id"] for s in stages}) == 3
        assert all(s["id"] and s["name"] for s in stages)
        ch = ZONES[z["id"]]["final"]["character"]
        assert ch in {c_["id"] for c_ in CHAR_DATA["characters"]}
    chars = {c_["id"]: c_ for c_ in CHAR_DATA["characters"]}
    assert [chars[cid]["zone"] for cid in ("junk_queen", "frost_giant", "one_eye_smith")] == ZONE_IDS
    # every alias resolves to a character id the record can canonicalise to
    for name, cid in DATA["aliases"].items():
        assert cid in chars and chars[cid]["name"] == name
    all_stage_ids = [s["id"] for z in DATA["zones"] for s in z["stages"]]
    assert len(all_stage_ids) == len(set(all_stage_ids))


# ---- record_get / a run seeds and marks its record -------------------------------------------


def test_new_run_seeds_a_fresh_record_and_marks_the_build(c) -> None:
    st = c("new_run", 5)
    rec = c("record_get", st)
    for f in SET_FIELDS:
        assert f in rec
    assert set(rec["collected"]) == STARTER_IDS
    assert set(rec["discovered"]) == STARTER_IDS
    assert rec["met"] == {} and rec["freed"] == {}
    assert rec["open"] == {} and rec["cleared"] == {} and rec["stages"] == {}
    assert rec["held"] == {} and rec["scrap"] == 0
    # the found ledger is the build in slot order, positions 1..6
    assert _ordered(rec["found"]) == [
        "head_basic", "chest_basic", "arm_basic",
        "arm_pile", "leg_basic", "leg_sprint",
    ]
    assert rec["found"] == st["record"]["found"]


def test_record_get_returns_a_copy_and_a_fresh_record_for_a_bare_state(c) -> None:
    rec = c("record_get", {})
    assert rec["scrap"] == 0 and rec["found"] == {}
    assert all(rec[f] == {} for f in SET_FIELDS)
    st = c("new_run", 5)
    got = c("record_get", st)
    got["discovered"]["tampered"] = True
    assert "tampered" not in c("record_get", st)["discovered"]


def test_owned_parts_count_as_collected(c) -> None:
    st = c("new_run", 5, {"owned": sorted(STARTER_IDS | {"arm_grab"})})
    rec = c("record_get", st)
    assert set(rec["collected"]) == STARTER_IDS | {"arm_grab"}
    assert set(rec["discovered"]) == STARTER_IDS | {"arm_grab"}
    # owned ids join the ledger first, in owned order; the build adds nothing new
    assert _ordered(rec["found"]) == sorted(STARTER_IDS | {"arm_grab"})


def test_the_found_ledger_grows_as_the_run_holds_parts(c) -> None:
    st = c("new_run", 7)
    st = c("begin_fight", st)["state"]
    st["foe"]["core"] = 0
    st["phase"] = "won"
    st["wins"] = 1
    slot = c("fight_status", st)["salvageable"][0]
    pid = st["foe"]["parts"][slot]["id"]
    st = c("salvage", st, slot)["state"]
    rec = c("record_get", st)
    assert pid not in STARTER_IDS
    assert rec["found"][pid] == 7  # next position after the six starters
    assert rec["collected"][pid] is True
    # record_from_run folds the same run end to end: the salvaged part is starred
    rec2 = c("record_from_run", st)
    assert rec2 == rec


def test_record_from_run_folds_a_fallen_run_and_unknowns(c) -> None:
    st = c("new_run", 7)
    st["found"] = ["leg_stomp", "a_part_from_another_era"]  # a hand-held run
    rec = c("record_from_run", st)
    assert rec["collected"]["leg_stomp"] is True
    assert rec["found"]["leg_stomp"] == 7
    assert rec["found"]["a_part_from_another_era"] == 8  # unknown ids keep a slot
    assert rec["collected"]["a_part_from_another_era"] is True
    # a bare or empty state folds into a fresh record without failing
    assert c("record_from_run", {}) == c("record_get", {})


def test_facing_a_foe_marks_its_parts_discovered(c) -> None:
    st = c("new_run", 5)
    st = c("begin_fight", st)["state"]
    rec = c("record_get", st)
    foe_ids = {p["id"] for p in st["foe"]["parts"].values()}
    assert foe_ids <= set(rec["discovered"])
    assert foe_ids - STARTER_IDS  # a faced foe teaches new parts
    assert rec["met"] == {}  # a classic foe is not a character


def test_salvage_and_wearing_count_as_collected(c) -> None:
    st = c("new_run", 7)
    st = c("begin_fight", st)["state"]
    st["foe"]["core"] = 0
    st["phase"] = "won"
    st["wins"] = 1
    slot = c("fight_status", st)["salvageable"][0]
    pid = st["foe"]["parts"][slot]["id"]
    st = c("salvage", st, slot)["state"]
    rec = c("record_get", st)
    assert rec["collected"][pid] is True and rec["discovered"][pid] is True
    # wearing a bagged part counts as collected too
    st2 = _bagged(c, c("new_run", 7), "arm_grab")
    st2 = c("equip", st2, "arm_grab", "left_arm")["state"]
    assert c("record_get", st2)["collected"]["arm_grab"] is True


# ---- ladders: stages seen, met at the top, cleared opens the next -----------------------------


def test_entering_a_zone_marks_the_stage_and_the_derived_open(c) -> None:
    st = c("enter_zone", c("new_run", 5), "rust_yard")["state"]
    rec = c("record_get", st)
    stage_ids = {s["id"] for s in ZONES["rust_yard"]["stages"]}
    assert set(rec["stages"]) <= stage_ids and len(rec["stages"]) == 1
    assert st["last_stage"] in stage_ids
    assert rec["open"] == {"rust_yard": True}  # first area is always open
    assert rec["cleared"] == {} and rec["met"] == {}


def test_a_locked_visit_marks_seen_but_never_grants_open(c) -> None:
    st = c("enter_zone", c("new_run", 5), "cold_storage")["state"]
    rec = c("record_get", st)
    assert "cold_storage" not in rec["open"] and rec["cleared"] == {}
    rows = {r["id"]: r for r in c("area_states", {"record": rec})}
    assert rows["cold_storage"]["state"] == "locked"
    # the stage was still seen — facing and opening are different marks
    assert set(rec["stages"]) <= {s["id"] for s in ZONES["cold_storage"]["stages"]}
    assert len(rec["stages"]) == 1


def test_stages_are_never_the_same_twice_in_a_row(c) -> None:
    st = c("new_run", 5)
    seen = []
    for _ in range(4):
        st["phase"] = "won"  # stand back down between entries
        st = c("enter_zone", st, "rust_yard")["state"]
        seen.append(st["last_stage"])
    for a, b in zip(seen, seen[1:]):
        assert a != b
    assert set(seen) <= {s["id"] for s in ZONES["rust_yard"]["stages"]}


def test_the_final_fight_marks_met_and_winning_clears_and_opens(c) -> None:
    st = _final_fight(c, 5, "rust_yard")
    rec = c("record_get", st)
    assert rec["met"] == {"junk_queen": True}  # met when the fight starts
    assert rec["cleared"] == {}
    st["foe"]["core"] = 0
    action, target = _greedy(c, st)
    st = c("take_turn", st, action, target)["state"]
    rec = c("record_get", st)
    assert rec["cleared"] == {"rust_yard": True}
    assert rec["open"]["rust_yard"] is True
    assert rec["open"]["cold_storage"] is True  # clearing opens the next area


# ---- record_merge: union laws, scrap by max, freed never reverts ------------------------------


def test_record_merge_union_and_max_scrap(c) -> None:
    a = {"discovered": {"arm_grab": True}, "met": {"junk_queen": True}, "scrap": 3}
    b = {"discovered": {"leg_stomp": True},
         "met": {"Junk Queen": True},   # the laptop's v1 name folds by alias
         "freed": {"junk_queen": True},
         "held": {"golden_bolt": True},
         "cleared": {"rust_yard": True},
         "scrap": 7}
    m_ab, m_ba = c("record_merge", a, b), c("record_merge", b, a)
    assert m_ab == m_ba  # commutative
    assert set(m_ab["discovered"]) == {"arm_grab", "leg_stomp"}
    assert m_ab["met"] == {"junk_queen": True}
    assert m_ab["freed"] == {"junk_queen": True}
    assert m_ab["held"] == {"golden_bolt": True}
    assert m_ab["cleared"] == {"rust_yard": True}
    assert m_ab["scrap"] == 7


def test_record_merge_is_idempotent_and_associative(c) -> None:
    a = {"discovered": {"arm_grab": True}, "scrap": 3, "visits": 2}
    b = {"met": {"junk_queen": True}, "scrap": 9, "visits": 5}
    empty = c("record_get", {})
    assert c("record_merge", a, a) == c("record_merge", a, empty)  # idempotent
    assert c("record_merge", a, empty) == c("record_merge", empty, a)
    d = {"cleared": {"rust_yard": True}, "scrap": 1}
    assert (c("record_merge", c("record_merge", a, b), d)
            == c("record_merge", a, c("record_merge", b, d)))      # associative
    m = c("record_merge", a, b)
    assert m["visits"] == 5  # carried counters merge by max


def test_record_merge_never_loses_freed_or_unknown_ids(c) -> None:
    m = c("record_merge", {"freed": {"junk_queen": True}}, {})
    assert m["freed"] == {"junk_queen": True}
    m = c("record_merge",
          {"discovered": {"a_part_from_another_era": True}, "met": {"Old Rival": True}},
          {"collected": {"gone_away": True}})
    assert m["discovered"]["a_part_from_another_era"] is True
    assert m["met"]["Old Rival"] is True
    assert m["collected"]["gone_away"] is True
    prog = c("record_progress", {"record": m})
    assert prog["aside"]["parts"] == ["a_part_from_another_era", "gone_away"]
    assert prog["aside"]["characters"] == ["Old Rival"]


def test_record_merge_does_not_touch_its_inputs(c) -> None:
    a = {"discovered": {"arm_grab": True}, "scrap": -4}
    b = {"met": {"junk_queen": True}, "scrap": 2}
    a0, b0 = copy.deepcopy(a), copy.deepcopy(b)
    m = c("record_merge", a, b)
    assert a == a0 and b == b0
    assert m["scrap"] == 2  # never below 0: a negative read clamps first


def test_record_merge_found_keeps_the_earliest_position(c) -> None:
    a = {"found": {"arm_basic": 1, "chest_basic": 2, "arm_grab": 3}}
    b = {"found": {"leg_sprint": 1, "arm_basic": 2, "leg_stomp": 3}}
    m_ab, m_ba = c("record_merge", a, b), c("record_merge", b, a)
    assert m_ab == m_ba  # commutative, positions and all
    # the first sighting anywhere wins the slot
    assert m_ab["found"] == {"arm_basic": 1, "leg_sprint": 1,
                             "chest_basic": 2, "arm_grab": 3, "leg_stomp": 3}
    # found implies collected, merged too
    assert set(m_ab["collected"]) == set(m_ab["found"])


# ---- merge laws, as a property: seeded random small records -----------------------------------


def _rand_record(rng, ids):
    """A random small record: some sets, maybe scrap, a found ledger, a
    carried counter and sometimes a parked `unknown` bucket."""
    rec = {}
    for f in SET_FIELDS:
        s = {i: True for i in ids if rng.random() < 0.25}
        if s or rng.random() < 0.4:
            rec[f] = s
    if rng.random() < 0.7:
        rec["scrap"] = rng.randrange(0, 20)
    if rng.random() < 0.6:
        rec["found"] = {i: n + 1 for n, i in
                        enumerate(rng.sample(ids, rng.randrange(0, 5)))}
    if rng.random() < 0.3:
        rec["visits"] = rng.randrange(0, 9)  # a carried counter
    if rng.random() < 0.3:
        rec["unknown"] = {"future_flag": rng.random() < 0.5,
                          "future_count": rng.randrange(0, 5)}
    return rec


def test_record_merge_laws_hold_over_seeded_random_records(c) -> None:
    rng = random.Random(20261130)
    ids = ["arm_grab", "leg_stomp", "Junk Queen", "gone_away",
           "a_part_from_another_era", "Old Rival"]
    empty = c("record_get", {})
    for _ in range(150):
        a, b, d = (_rand_record(rng, ids) for _ in range(3))
        m_ab, m_ba = c("record_merge", a, b), c("record_merge", b, a)
        assert m_ab == m_ba  # commutative
        m_aa = c("record_merge", a, a)
        assert m_aa == c("record_merge", a, empty)  # idempotent
        assert c("record_merge", m_ab, m_ab) == m_ab
        assert (c("record_merge", c("record_merge", a, b), d)
                == c("record_merge", a, c("record_merge", b, d)))  # associative
        # freed, discovered and collected only grow: the merge keeps every mark
        can_a, can_b = c("record_merge", a, empty), c("record_merge", b, empty)
        for f in ("freed", "discovered", "collected"):
            for i in can_a[f]:
                assert m_ab[f][i] is True
            for i in can_b[f]:
                assert m_ab[f][i] is True


# ---- the gallery calls -----------------------------------------------------------------------


def test_list_parts_rows(c) -> None:
    st = {"record": {"discovered": {"arm_grab": True, "gone_away": True},
                     "collected": {"arm_pile": True, "arm_grab": True}}}
    rows = c("list_parts", st)
    assert [r["id"] for r in rows] == [p["id"] for p in DATA["parts"]]
    by_id = {r["id"]: r for r in rows}
    grab = by_id["arm_grab"]
    assert grab == {"id": "arm_grab", "name": "Grapple Claw", "brand": "Salvage",
                    "slot": "arm", "seen": True, "owned": True}
    assert by_id["arm_pile"]["seen"] is True and by_id["arm_pile"]["owned"] is True
    assert by_id["leg_stomp"]["seen"] is False and by_id["leg_stomp"]["owned"] is False
    assert by_id["Trueflame_head"]["brand"] == "Trueflame"
    assert by_id["head_basic"]["slot"] == "head"
    assert by_id["Trueflame_right_leg"]["slot"] == "leg"
    # nothing is masked today: no part row is flagged secret in the data
    assert all("secret" not in r for r in rows)
    # an unknown collected id is kept aside, not a row
    prog = c("record_progress", st)
    assert prog["aside"]["parts"] == ["gone_away"]


def test_list_characters_rows(c) -> None:
    st = {"record": {"met": {"junk_queen": True}, "freed": {"junk_queen": True}}}
    rows = c("list_characters", st)
    # the three rq-11 secret characters trail, masked as "?" until met
    assert [r["id"] for r in rows] == [
        "junk_queen", "frost_giant", "one_eye_smith", "?", "?", "?"]
    assert rows[0] == {"id": "junk_queen", "name": "Junk Queen",
                       "met": True, "freed": True}
    assert rows[1] == {"id": "frost_giant", "name": "Frost Giant",
                       "met": False, "freed": False}
    for r in rows[3:]:
        assert r == {"id": "?", "name": "?", "met": False,
                     "freed": False, "secret": True}


def test_a_secret_row_is_masked_until_seen() -> None:
    """The rq-11 secret rows use the flag for real; a scratch runtime still
    exercises the mask on a flagged part and a flagged ordinary character:
    hidden as "?", never in a percentage total."""
    files = load_game_files("chimera_scrapyard")
    ex = Executor.__new__(Executor)
    ex._lua = lupa.LuaRuntime(unpack_returned_tuples=True)
    ex._lua.execute(files.engine_source + "\n\n" + files.logic)
    ex._lua.execute(
        "SCRAPYARD_CONTENT.parts[1].secret = true;"
        "SCRAPYARD_CONTENT.characters[1].secret = true")
    st = {"record": {}}
    assert ex.call("list_parts", st)[0] == {"id": "?", "name": "?", "brand": "?",
                                            "slot": "?", "seen": False,
                                            "owned": False, "secret": True}
    assert ex.call("list_characters", st)[0] == {"id": "?", "name": "?",
                                                 "met": False, "freed": False,
                                                 "secret": True}
    prog = ex.call("record_progress", st)
    assert prog["pages"]["parts"]["total"] == len(DATA["parts"]) - 1
    assert prog["pages"]["characters"]["total"] == 2
    assert prog["secrets"] == 0  # an unfound secret gives nothing away
    pid = DATA["parts"][0]["id"]
    assert ex.call("list_parts", {"record": {"discovered": {pid: True}}})[0]["id"] == pid
    prog2 = ex.call("record_progress",
                    {"record": {"met": {"junk_queen": True}}})
    assert prog2["pages"]["characters"]["secrets"] == 1
    assert prog2["pages"]["characters"]["found"] == 0  # not an ordinary entry


def test_area_states_are_in_road_order(c) -> None:
    rows = c("area_states", {"record": {}})
    assert [r["id"] for r in rows] == ZONE_IDS
    assert [r["name"] for r in rows] == ["Rust Yard", "Cold Storage", "Slag Row"]
    assert [r["state"] for r in rows] == ["open", "locked", "locked"]
    assert [r["stages_total"] for r in rows] == [3, 3, 3]
    # clearing the first opens the second only
    rows = c("area_states", {"record": {"cleared": {"rust_yard": True}}})
    assert [r["state"] for r in rows] == ["cleared", "open", "locked"]
    # clearing out of order still keeps the first open
    rows = c("area_states", {"record": {"cleared": {"slag_row": True}}})
    assert [r["state"] for r in rows] == ["open", "locked", "cleared"]
    # explicit open marks + stages seen
    rows = c("area_states", {"record": {"open": {"cold_storage": True},
                                        "stages": {"crane_dock": True,
                                                   "junk_throne": True}}})
    assert [r["state"] for r in rows] == ["open", "open", "locked"]
    assert rows[0]["stages_seen"] == 2 and rows[1]["stages_seen"] == 0


def test_unlock_check_names_open_areas_and_the_next(c) -> None:
    uc = c("unlock_check", {"record": {}})
    assert uc["order"] == ZONE_IDS
    assert uc["open"] == {"rust_yard": True}
    assert uc["cleared"] == {}
    assert uc["next"] == "rust_yard"
    uc = c("unlock_check", {"record": {"cleared": {"rust_yard": True}}})
    assert uc["open"] == {"rust_yard": True, "cold_storage": True}
    assert uc["cleared"] == {"rust_yard": True}
    assert uc["next"] == "cold_storage"
    uc = c("unlock_check", {"record": {"cleared": {z: True for z in ZONE_IDS}}})
    assert "next" not in uc  # nil crosses as an absent key
    assert set(uc["open"]) == set(ZONE_IDS) and set(uc["cleared"]) == set(ZONE_IDS)


def test_record_progress_percentages_and_aside(c) -> None:
    parts15 = sorted(p["id"] for p in DATA["parts"])[:15]
    st = {"record": {"discovered": {p: True for p in parts15},
                     "met": {"junk_queen": True},
                     "open": {"rust_yard": True},
                     "stages": {"crane_dock": True, "scrap_market": True}}}
    prog = c("record_progress", st)
    assert prog["pages"]["parts"] == {"found": 15, "total": 30,
                                      "percent": 50, "secrets": 0}
    assert prog["pages"]["characters"] == {"found": 1, "total": 3,
                                           "percent": 33, "secrets": 0}
    assert prog["pages"]["areas"] == {"found": 1, "total": 3,
                                      "percent": 33, "secrets": 0}
    assert prog["pages"]["stages"] == {"found": 2, "total": 9,
                                       "percent": 22, "secrets": 0}
    assert prog["found"] == 19 and prog["total"] == 45
    assert prog["percent"] == (19 * 100) // 45
    # rq-11's secret rows exist but nothing here earns or marks them yet;
    # the count stays apart, so the visible percentage gives nothing away
    assert prog["secrets"] == 0


# ---- the frozen samples: pinned bytes and the v1 walk forward ---------------------------------


def test_frozen_samples_are_pinned_byte_for_byte() -> None:
    assert V1_RECORD_TEXT == (
        '{"check":2236142124,"magic":"rfdsave","payload":"{\\"collected\\":{\\"arm_basic\\":true,'
        '\\"arm_pile\\":true,\\"chest_basic\\":true,\\"head_basic\\":true,\\"leg_basic\\":true,'
        '\\"leg_sprint\\":true},\\"discovered\\":{\\"Quicksilver_chest\\":true,'
        '\\"Quicksilver_head\\":true,\\"Quicksilver_left_arm\\":true,\\"Quicksilver_left_leg\\":true,'
        '\\"Quicksilver_right_arm\\":true,\\"Quicksilver_right_leg\\":true,\\"arm_basic\\":true,'
        '\\"arm_grab\\":true,\\"arm_pile\\":true,\\"chest_basic\\":true,\\"chest_light\\":true,'
        '\\"head_basic\\":true,\\"head_tactical\\":true,\\"leg_basic\\":true,\\"leg_sprint\\":true,'
        '\\"leg_stomp\\":true},\\"ladders\\":{\\"rust_yard\\":true},\\"met\\":{\\"Clank\\":true,'
        '\\"Junk Queen\\":true,\\"Wobble\\":true,\\"Zip\\":true},\\"scrap\\":0}","version":1}'
    )
    assert V2_RECORD_TEXT == (
        '{"check":704771425,"magic":"rfdsave","payload":"{\\"cleared\\":{\\"rust_yard\\":true},'
        '\\"collected\\":{\\"arm_basic\\":true,\\"arm_pile\\":true,\\"chest_basic\\":true,'
        '\\"head_basic\\":true,\\"leg_basic\\":true,\\"leg_sprint\\":true},\\"discovered\\":'
        '{\\"Quicksilver_chest\\":true,\\"Quicksilver_head\\":true,\\"Quicksilver_left_arm\\":true,'
        '\\"Quicksilver_left_leg\\":true,\\"Quicksilver_right_arm\\":true,'
        '\\"Quicksilver_right_leg\\":true,\\"arm_basic\\":true,\\"arm_grab\\":true,\\"arm_pile\\":true,'
        '\\"chest_basic\\":true,\\"chest_light\\":true,\\"head_basic\\":true,\\"head_tactical\\":true,'
        '\\"leg_basic\\":true,\\"leg_sprint\\":true,\\"leg_stomp\\":true},\\"freed\\":[],\\"held\\":[],'
        '\\"met\\":{\\"Clank\\":true,\\"Wobble\\":true,\\"Zip\\":true,\\"junk_queen\\":true},'
        '\\"open\\":{\\"cold_storage\\":true},\\"scrap\\":0,'
        '\\"stages\\":{\\"crane_dock\\":true,\\"scrap_market\\":true}}","version":2}'
    )
    assert V3_RECORD_TEXT == (
        '{"check":1149184505,"magic":"rfdsave","payload":"{\\"cleared\\":{\\"rust_yard\\":true},'
        '\\"collected\\":{\\"arm_basic\\":true,\\"arm_grab\\":true,\\"arm_pile\\":true,'
        '\\"chest_basic\\":true,\\"head_basic\\":true,\\"leg_basic\\":true,\\"leg_sprint\\":true,'
        '\\"leg_stomp\\":true},\\"discovered\\":{\\"Quicksilver_chest\\":true,'
        '\\"Quicksilver_head\\":true,\\"Quicksilver_left_arm\\":true,\\"Quicksilver_left_leg\\":true,'
        '\\"Quicksilver_right_arm\\":true,\\"Quicksilver_right_leg\\":true,\\"arm_basic\\":true,'
        '\\"arm_grab\\":true,\\"arm_pile\\":true,\\"chest_basic\\":true,\\"chest_light\\":true,'
        '\\"head_basic\\":true,\\"head_tactical\\":true,\\"leg_basic\\":true,\\"leg_sprint\\":true,'
        '\\"leg_stomp\\":true},\\"found\\":{\\"arm_basic\\":3,\\"arm_grab\\":7,\\"arm_pile\\":4,'
        '\\"chest_basic\\":2,\\"head_basic\\":1,\\"leg_basic\\":5,\\"leg_sprint\\":6,'
        '\\"leg_stomp\\":8},\\"freed\\":[],\\"held\\":[],\\"met\\":{\\"Clank\\":true,'
        '\\"Wobble\\":true,\\"Zip\\":true,\\"junk_queen\\":true},\\"open\\":{\\"cold_storage\\":true},'
        '\\"scrap\\":0,\\"stages\\":{\\"crane_dock\\":true,\\"scrap_market\\":true}}","version":3}'
    )
    assert V4_RECORD_TEXT == (
        '{"check":1419029985,"magic":"rfdsave","payload":"{\\"cleared\\":{\\"rust_yard\\":true},'
        '\\"collected\\":{\\"Quicksilver_chest\\":true,\\"Quicksilver_head\\":true,'
        '\\"Quicksilver_left_arm\\":true,\\"Quicksilver_left_leg\\":true,'
        '\\"Quicksilver_right_arm\\":true,\\"Quicksilver_right_leg\\":true,'
        '\\"arm_basic\\":true,\\"arm_grab\\":true,\\"arm_pile\\":true,'
        '\\"chest_basic\\":true,\\"head_basic\\":true,\\"leg_basic\\":true,'
        '\\"leg_sprint\\":true,\\"leg_stomp\\":true},\\"discovered\\":'
        '{\\"Quicksilver_chest\\":true,\\"Quicksilver_head\\":true,'
        '\\"Quicksilver_left_arm\\":true,\\"Quicksilver_left_leg\\":true,'
        '\\"Quicksilver_right_arm\\":true,\\"Quicksilver_right_leg\\":true,'
        '\\"arm_basic\\":true,\\"arm_grab\\":true,\\"arm_pile\\":true,'
        '\\"chest_basic\\":true,\\"chest_light\\":true,\\"head_basic\\":true,'
        '\\"head_tactical\\":true,\\"leg_basic\\":true,\\"leg_sprint\\":true,'
        '\\"leg_stomp\\":true},\\"found\\":{\\"Quicksilver_chest\\":9,'
        '\\"Quicksilver_head\\":10,\\"Quicksilver_left_arm\\":11,'
        '\\"Quicksilver_left_leg\\":12,\\"Quicksilver_right_arm\\":13,'
        '\\"Quicksilver_right_leg\\":14,\\"arm_basic\\":3,\\"arm_grab\\":7,'
        '\\"arm_pile\\":4,\\"chest_basic\\":2,\\"head_basic\\":1,\\"leg_basic\\":5,'
        '\\"leg_sprint\\":6,\\"leg_stomp\\":8},\\"freed\\":[],\\"held\\":[],'
        '\\"met\\":{\\"Clank\\":true,\\"Wobble\\":true,\\"Zip\\":true,'
        '\\"junk_queen\\":true},\\"open\\":{\\"cold_storage\\":true},\\"scrap\\":0,'
        '\\"set_clears\\":{\\"rust_yard:Quicksilver\\":true},'
        '\\"stages\\":{\\"crane_dock\\":true,\\"scrap_market\\":true}}","version":4}'
    )
    assert json.loads(V1_RECORD_TEXT)["version"] == 1
    assert json.loads(V2_RECORD_TEXT)["version"] == 2
    assert json.loads(V3_RECORD_TEXT)["version"] == 3
    assert json.loads(V4_RECORD_TEXT)["version"] == 4


def test_v1_record_walks_forward_through_the_crosswalk(save) -> None:
    ok, rec = save.api.unpack_record(V1_RECORD_TEXT)
    assert ok is True
    rec = _to_py(rec)
    assert rec["cleared"] == {"rust_yard": True}   # ladders renamed to cleared
    assert "ladders" not in rec
    for f in ("freed", "open", "stages", "held", "set_clears"):
        assert rec[f] == {}
    assert rec["met"] == {"Clank": True, "Junk Queen": True,
                          "Wobble": True, "Zip": True}
    assert len(rec["discovered"]) == 16 and len(rec["collected"]) == 6
    assert rec["scrap"] == 0
    # v3 walks the ledger in from `collected`, ordered by id (a set kept no order)
    assert rec["found"] == {"arm_basic": 1, "arm_pile": 2, "chest_basic": 3,
                            "head_basic": 4, "leg_basic": 5, "leg_sprint": 6}
    # the walked record seeds a run: aliases fold, unknown names keep aside
    ok2, rec2 = save.api.unpack_record(V2_RECORD_TEXT)
    assert ok2 is True
    rec2 = _to_py(rec2)
    assert rec2["found"] == rec["found"]  # the same six collected, same order


def test_v3_record_unpacks_and_round_trips(save) -> None:
    ok, rec_lua = save.api.unpack_record(V3_RECORD_TEXT)
    assert ok is True
    rec = _to_py(rec_lua)
    assert rec["found"]["arm_grab"] == 7
    assert _ordered(rec["found"])[:6] == [
        "head_basic", "chest_basic", "arm_basic",
        "arm_pile", "leg_basic", "leg_sprint"]
    # a read-then-written v3 record keeps every field, ledger included
    ok2, back = save.api.unpack_record(save.api.pack_record(rec_lua))
    assert ok2 is True
    assert _to_py(back) == rec


def test_v4_record_unpacks_and_round_trips(save) -> None:
    ok, rec_lua = save.api.unpack_record(V4_RECORD_TEXT)
    assert ok is True
    rec = _to_py(rec_lua)
    # the new field lands: rust_yard was cleared wearing a full Quicksilver set
    assert rec["set_clears"] == {"rust_yard:Quicksilver": True}
    # a read-then-written v4 record keeps every field, set_clears included
    ok2, back = save.api.unpack_record(save.api.pack_record(rec_lua))
    assert ok2 is True
    assert _to_py(back) == rec


# ---- deep validation: a crafted or damaged record is set aside, never a crash ------------------


def _pack_record_payload(save, table):
    """A checksum-valid record save whose payload is `table` — the writer does
    not validate, so this builds the damage a reader must catch."""
    return save.lua.globals().Framework.save.pack(
        3, save.lua.table_from(table, recursive=True))


def test_read_record_rejects_wrong_types(save) -> None:
    for bad in (
        {"discovered": {"arm_grab": "yes"}},          # a mark that is not true
        {"discovered": {"arm_grab": False}},
        {"met": ["junk_queen"]},                       # non-string keys in a set
        {"cleared": {"": True}},                       # an empty id
        {"collected": "lots"},
        {"scrap": -3},                                 # the wallet never goes below 0
        {"scrap": "lots"},
        {"scrap": 2.5},                                # not a whole count
        {"found": {"arm_basic": 0}},                   # positions start at 1
        {"found": {"arm_basic": "first"}},
        {"found": [1.5, "arm_basic"]},                 # a position, not an id
        {"found": "ledger"},
        {"unknown": "oops"},
    ):
        res = save.api.unpack_record(_pack_record_payload(save, bad))
        assert res[0] is False and isinstance(res[1], str), bad
        assert len(res) < 3 or res[2] is not True, bad  # damage, never "newer"


def test_read_record_rejects_oversize_and_too_deep(save) -> None:
    big = {"met": {"id%05d" % i: True for i in range(5000)}}
    ok, reason = save.api.unpack_record(_pack_record_payload(save, big))
    assert ok is False and "too many" in reason
    deep = {"futures": {"a": {"b": {"c": {"d": {"e": {"f": {"g": {"h": {
        "i": {"j": True}}}}}}}}}}}
    ok, reason = save.api.unpack_record(_pack_record_payload(save, deep))
    assert ok is False and "too deep" in reason
    wide = {"futures": ["x"] * 5000}
    ok, reason = save.api.unpack_record(_pack_record_payload(save, wide))
    assert ok is False and "too many" in reason


def test_a_newer_record_version_is_set_aside_not_crashed(save) -> None:
    text = save.lua.globals().Framework.save.pack(
        99, save.lua.table_from({"scrap": 4}, recursive=True))
    ok, reason, newer = save.api.unpack_record(text)
    assert ok is False and isinstance(reason, str)
    assert newer is True  # left alone for the newer build


def test_unknown_fields_park_and_write_back(save) -> None:
    text = _pack_record_payload(save, {
        "collected": {"arm_grab": True, "a_part_from_another_era": True},
        "visits": 5,
        "future_table": {"x": True, "y": "tag"},
        "unknown": {"stashed": True},
    })
    ok, rec_lua = save.api.unpack_record(text)
    assert ok is True
    rec = _to_py(rec_lua)
    # unknown ids stay in their sets; unknown fields park in `unknown`
    assert rec["collected"]["a_part_from_another_era"] is True
    assert rec["unknown"] == {"visits": 5,
                            "future_table": {"x": True, "y": "tag"},
                            "stashed": True}
    # write-back hoists them to top level — a round trip drops nothing
    ok2, back = save.api.unpack_record(save.api.pack_record(rec_lua))
    assert ok2 is True
    assert _to_py(back) == rec


def test_scrap_wallet_round_trips_and_never_lost_against_older(c, save) -> None:
    # slice 14 earns and spends; today the wallet only has to survive: it
    # round-trips through the v3 shape and a merge with an older record
    # (one without the field) can never take it away.
    rec = save.api.new_record()
    rec["scrap"] = 12
    ok, back = save.api.unpack_record(save.api.pack_record(rec))
    assert ok is True and _to_py(back)["scrap"] == 12
    m = c("record_merge", {"scrap": 12}, {"met": {"junk_queen": True}})
    assert m["scrap"] == 12
    m = c("record_merge", {"met": {"junk_queen": True}}, {"scrap": 12})
    assert m["scrap"] == 12


def test_a_frozen_v1_record_seeds_a_run_and_resolves_aliases(c, save) -> None:
    ok, rec = save.api.unpack_record(V1_RECORD_TEXT)
    assert ok is True
    st = c("new_run", 5, {"record": _to_py(rec)})
    got = c("record_get", st)
    assert got["met"] == {"Clank": True, "Wobble": True, "Zip": True,
                          "junk_queen": True}
    assert got["cleared"] == {"rust_yard": True}
    uc = c("unlock_check", st)
    assert uc["next"] == "cold_storage"
    prog = c("record_progress", st)
    assert prog["aside"]["characters"] == ["Clank", "Wobble", "Zip"]
    chars = {r["id"] for r in c("list_characters", st)}
    assert "Junk Queen" not in chars and "junk_queen" in chars


def test_a_packed_record_round_trips(save) -> None:
    rec = save.api.new_record()
    for k, v in (("discovered", "arm_grab"), ("met", "junk_queen"),
                 ("cleared", "rust_yard"), ("open", "cold_storage"),
                 ("stages", "crane_dock"), ("held", "golden_bolt"),
                 ("freed", "junk_queen")):
        rec[k][v] = True
    rec["scrap"] = 12
    ok, back = save.api.unpack_record(save.api.pack_record(rec))
    assert ok is True
    back = _to_py(back)
    assert back["scrap"] == 12
    for k, v in (("discovered", "arm_grab"), ("met", "junk_queen"),
                 ("cleared", "rust_yard"), ("open", "cold_storage"),
                 ("stages", "crane_dock"), ("held", "golden_bolt"),
                 ("freed", "junk_queen")):
        assert back[k] == {v: True}


def test_the_record_rides_inside_a_run_save(c, save) -> None:
    st = _to_py(_final_win(c, 5, "rust_yard"))
    screen = save.lua.table_from(
        {"run": st, "cleared": {}, "said": {}}, recursive=True)
    ok, back = save.api.unpack_run(save.api.pack_run(screen))
    assert ok is True
    rec = _to_py(back)["run"]["record"]
    assert rec["cleared"] == {"rust_yard": True}
    assert rec["open"]["cold_storage"] is True
    assert rec["met"]["junk_queen"] is True


# ---- determinism across runtimes --------------------------------------------------------------


def _runtime_caller(module):
    files = load_game_files("chimera_scrapyard")
    src = files.engine_source + "\n\n" + files.logic
    ex = Executor.__new__(Executor)
    ex._lua = module.LuaRuntime(unpack_returned_tuples=True)
    ex._lua.execute(src)
    return ex.call


def test_record_calls_agree_on_lua53_lua54_and_default(c) -> None:
    callers = [_runtime_caller(lupa.lua53), _runtime_caller(lupa.lua54),
               _runtime_caller(lupa), c]
    rec = {"discovered": {"arm_grab": True, "gone_away": True},
           "collected": {"arm_grab": True},
           "found": {"arm_grab": 1, "gone_away": 2},
           "met": {"Junk Queen": True, "Wobble": True},
           "open": {"cold_storage": True},
           "stages": {"crane_dock": True},
           "scrap": 4}
    a, b = {"met": {"junk_queen": True}, "scrap": 2, "visits": 3,
            "found": {"arm_grab": 2}}, {"freed": {"junk_queen": True},
                                       "scrap": 9, "visits": 1,
                                       "found": {"arm_grab": 4, "leg_stomp": 1}}
    st = {"record": rec, "found": ["leg_stomp", "arm_grab"]}
    for fn, args in [("record_get", (st,)), ("record_from_run", (st,)),
                     ("record_merge", (a, b)),
                     ("record_progress", (st,)), ("list_parts", (st,)),
                     ("list_characters", (st,)), ("area_states", (st,)),
                     ("unlock_check", (st,))]:
        got = [f(fn, *args) for f in callers]
        assert got[0] == got[1] == got[2] == got[3], fn
