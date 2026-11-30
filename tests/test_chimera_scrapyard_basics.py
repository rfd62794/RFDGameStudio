"""test_chimera_scrapyard_basics.py — Scrapyard rules queue, slice rq-2:
one unlimited weak basic attack beside each part's signature moves.

A Basic is derived from data (data.yaml `basics`): power_pct percent of the
part's first move's power at the same accuracy; a part whose first move does no
damage (heads and chests today) takes the weak numbers — its first damaging
move while the signature stays defensive. uses -1 is unlimited, the same
convention as Ram; a destroyed part loses its Basic with everything else; Ram
stays the last resort; and a generated foe never lists a Basic, so its seeded
choices stay as they were (the pinned fixture replays identically).
"""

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
MOVES_BY_PART = {}
for m in DATA["moves"]:
    MOVES_BY_PART.setdefault(m["part"], []).append(m)
BASICS = DATA["basics"]
SLOTS = ["head", "chest", "left_arm", "right_arm", "left_leg", "right_leg"]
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


def _fight(c, seed=5, player=None, foe=None):
    """A fight in progress; player/foe override parts by {slot: part_id}."""
    st = c("begin_fight", c("new_run", seed))["state"]
    for side, ids in (("player", player), ("foe", foe)):
        for slot, pid in (ids or {}).items():
            d = PART_DATA[pid]
            p = {k: v for k, v in d.items() if k not in ("price", "description", "range")}
            p.update(health=d["health"], max_health=d["health"], is_destroyed=False,
                     uses={m["id"]: m["uses"] for m in DATA["moves"] if m["part"] == pid})
            st[side]["parts"][slot] = p
    return st


def _invalid(res, action):
    assert len(res["events"]) == 1 and res["events"][0]["type"] == "invalid"
    assert res["events"][0]["action"] == action
    return res["events"][0]["reason"]


def _basic_of(part_id):
    """The derived Basic id: <part>_<lowercase basic name> (rq-3: no doubled
    ``_basic`` on the four starter parts)."""
    cls = PART_DATA[part_id]["slot"]
    if cls not in ("head", "chest"):
        cls = cls[-3:]
    return f"{part_id}_{BASICS['names'][cls].lower()}"


def _expected_basic(part_id):
    """(power, accuracy) the slice derives for a part's Basic."""
    m0 = MOVES_BY_PART[part_id][0]
    if m0["kind"] in ("strike", "shot"):
        return max(1, m0["power"] * BASICS["power_pct"] // 100), m0["accuracy"]
    return BASICS["weak"]["power"], BASICS["weak"]["accuracy"]


# ---- the data contract ------------------------------------------------------------


def test_basics_block_is_data() -> None:
    b = BASICS
    assert set(b) == {"power_pct", "weak", "foes", "names"}
    assert 1 <= b["power_pct"] < 100
    assert b["weak"]["power"] > 0 and b["weak"]["accuracy"] > 0
    assert set(b["names"]) == {"head", "chest", "arm", "leg"}
    # single-word names keep the derived move ids clean (<part>_<name>)
    assert all(isinstance(n, str) and n.isalpha() for n in b["names"].values())
    # basic ids never collide with move, skill or ram ids
    taken = {m["id"] for m in DATA["moves"]}
    taken |= {s["id"] for s in DATA["skills"]} | {DATA["battle"]["ram"]["id"]}
    for p in DATA["parts"]:
        assert _basic_of(p["id"]) not in taken


# ---- every worn part offers exactly one Basic, listed first ---------------------------


def test_every_part_slot_offers_one_basic_then_specials(c) -> None:
    st = _fight(c)
    rows = [r for r in c("list_moves", st, "player") if r["id"] != "ram"]
    by_slot = {}
    for r in rows:
        by_slot.setdefault(r["source_slot"], []).append(r)
    for slot in SLOTS:
        pid = STARTER_IDS[slot]
        sig_ids = [m["id"] for m in MOVES_BY_PART[pid]]
        listed = [r["id"] for r in by_slot[slot]]
        assert listed == [_basic_of(pid)] + sig_ids, slot
        basic = by_slot[slot][0]
        assert basic["basic"] is True and basic["kind"] == "strike"
        assert basic["uses_left"] == basic["uses_max"] == -1
        assert all(r["basic"] is False for r in by_slot[slot][1:])
    assert sum(1 for r in rows if r["basic"]) == 6


def test_basic_power_and_accuracy_follow_the_signature(c) -> None:
    st = _fight(c, player={
        "head": "head_basic", "chest": "chest_basic", "left_arm": "arm_grab",
        "right_arm": "Trueflame_right_arm", "left_leg": "leg_stomp",
        "right_leg": "Quicksilver_right_leg"})
    rows = {r["source_slot"]: r for r in c("list_moves", st, "player") if r["basic"] is True}
    for slot, pid in (("head", "head_basic"), ("chest", "chest_basic"), ("left_arm", "arm_grab"),
                      ("right_arm", "Trueflame_right_arm"), ("left_leg", "leg_stomp"),
                      ("right_leg", "Quicksilver_right_leg")):
        power, acc = _expected_basic(pid)
        row = rows[slot]
        assert row["id"] == _basic_of(pid) and row["power"] == power and row["accuracy"] == acc, (slot, row)


def test_weak_basic_for_parts_whose_signature_does_no_damage(c) -> None:
    # every head but head_basic and every chest has a defensive signature: the
    # Basic is its first damaging move at the weak numbers, signature untouched
    weak = (BASICS["weak"]["power"], BASICS["weak"]["accuracy"])
    for pid in ("head_tactical", "head_iron", "chest_basic", "chest_heavy", "chest_light",
                "Trueflame_head", "Trueflame_chest", "Icevault_head", "Icevault_chest",
                "Quicksilver_head", "Quicksilver_chest"):
        first = MOVES_BY_PART[pid][0]
        assert first["kind"] in ("guard", "utility") and first["power"] == 0, pid
        st = _fight(c, player={PART_DATA[pid]["slot"]: pid})
        row = next(r for r in c("list_moves", st, "player") if r["id"] == _basic_of(pid))
        assert (row["power"], row["accuracy"]) == weak and row["usable"], pid


# ---- a Basic is unlimited ---------------------------------------------------------


def test_a_basic_never_runs_out(c) -> None:
    st = _fight(c, foe={"chest": "chest_heavy"})
    st["foe"]["parts"]["chest"].update(health=9999, max_health=9999)
    st["foe"]["core"] = st["foe"]["core_max"] = 9999
    st["player"]["core"] = st["player"]["core_max"] = 9999
    for p in st["player"]["parts"].values():
        p.update(health=9999, max_health=9999)
    bid = _basic_of("arm_basic")
    used = 0
    while st["phase"] == "fight" and used < 14:
        row = next(r for r in c("list_moves", st, "player") if r["id"] == bid)
        assert row["usable"] and row["uses_left"] == -1, (used, row)
        res = c("take_turn", st, bid, "chest")
        assert not any(e["type"] == "invalid" for e in res["events"])
        st = res["state"]
        used += 1
    assert used == 14  # more than any signature's use count, still -1 left


def test_a_basic_can_hit_and_never_recoils(c) -> None:
    st = _fight(c)
    bid = _basic_of("arm_basic")
    hits = 0
    for seed in range(1, 120):
        st_seed = dict(st, seed=seed)
        want = next(r for r in c("list_targets", st_seed, bid) if r["target"] == "chest")
        res = c("take_turn", st_seed, bid, "chest")
        ev = res["events"]
        hit = next((e for e in ev if e["type"] == "part_damage" and e["side"] == "foe"
                    and e["slot"] == "chest"), None)
        if hit:
            hits += 1
            assert 1 <= hit["amount"] <= want["part_damage"]
            assert not any(e["type"] == "core_damage" and e["side"] == "player"
                           and e.get("source") == "recoil" for e in ev)
            move = next(e for e in ev if e["type"] == "move" and e["side"] == "player")
            assert move["id"] == bid and move["clip"] == "attack_melee"
    assert hits >= 3


def test_basic_targets_every_part_and_the_exposed_core(c) -> None:
    st = _fight(c)
    rows = c("list_targets", st, _basic_of("arm_basic"))
    assert [r["target"] for r in rows] == SLOTS + ["core"]
    assert all(r["allowed"] for r in rows[:-1])
    assert rows[-1]["allowed"] is False and rows[-1]["reason"] == "core not exposed"
    st["foe"]["exposed"] = True
    rows = c("list_targets", st, _basic_of("arm_basic"))
    assert rows[-1]["allowed"] and rows[-1]["core_damage"] == _expected_basic("arm_basic")[0]


# ---- the same limits as every move -------------------------------------------------


def test_destroyed_part_loses_its_basic(c) -> None:
    st = _fight(c)
    st["player"]["parts"]["right_arm"].update(health=0, is_destroyed=True)
    row = next(r for r in c("list_moves", st, "player") if r["id"] == _basic_of("arm_pile"))
    assert row["usable"] is False and row["reason"] == "part destroyed"
    res = c("take_turn", st, _basic_of("arm_pile"), "chest")
    assert _invalid(res, _basic_of("arm_pile")) == "part destroyed"
    assert res["state"] == st


def test_held_limb_loses_its_basic_for_the_turn(c) -> None:
    st = _fight(c)
    st["player"]["status"]["held"]["left_arm"] = st["turn_no"] + 1
    row = next(r for r in c("list_moves", st, "player") if r["id"] == _basic_of("arm_basic"))
    assert row["usable"] is False and row["reason"] == "limb held"


def test_ram_stays_the_last_resort(c) -> None:
    st = _fight(c)
    for slot in SLOTS:
        st["player"]["parts"][slot].update(health=0, is_destroyed=True)
    usable = [r["id"] for r in c("list_moves", st, "player") if r["usable"]]
    assert usable == ["ram"]


# ---- the foe's side stays as it was ----------------------------------------------------


def test_generated_foes_never_list_a_basic(c) -> None:
    st = c("begin_fight", c("new_run", 3))["state"]
    assert not any(r.get("basic") for r in c("list_moves", st, "foe"))
    for zid in ("rust_yard", "slag_row"):
        s = c("enter_zone", c("new_run", 3), zid)["state"]
        assert not any(r.get("basic") for r in c("list_moves", s, "foe")), zid
        assert s["foe"]["no_basics"] is True


def test_two_worn_copies_share_the_basic_id(c) -> None:
    st = _fight(c, player={"left_arm": "arm_pile", "right_arm": "arm_pile"})
    rows = [r for r in c("list_moves", st, "player") if r["id"] == _basic_of("arm_pile")]
    assert [r["source_slot"] for r in rows] == ["left_arm", "right_arm"]
    st["player"]["parts"]["left_arm"].update(health=0, is_destroyed=True)
    alive = [r for r in c("list_moves", st, "player")
             if r["id"] == _basic_of("arm_pile") and r["usable"]]
    assert [r["source_slot"] for r in alive] == ["right_arm"]


# ---- determinism ------------------------------------------------------------------------


def _runtime_caller(module):
    files = load_game_files("chimera_scrapyard")
    src = files.engine_source + "\n\n" + files.logic
    ex = Executor.__new__(Executor)
    ex._lua = module.LuaRuntime(unpack_returned_tuples=True)
    ex._lua.execute(src)
    return ex.call


def _basic_fight(c, seed):
    """Replayable fight driven only by basics; same engine, same result."""
    st = c("begin_fight", c("new_run", seed))["state"]
    log = []
    while st["phase"] == "fight":
        moves = [m for m in c("list_moves", st, "player") if m.get("basic") and m["usable"]]
        if not moves:
            break
        best = max(moves, key=lambda m: m["power"])
        target = next(r["target"] for r in c("list_targets", st, best["id"]) if r["allowed"])
        res = c("take_turn", st, best["id"], target)
        st = res["state"]
        log.append([(e["type"], e.get("side")) for e in res["events"]])
    return st["phase"], st["turn_no"], log


def test_basic_fights_replay_on_lua53_lua54_and_default(c) -> None:
    callers = [_runtime_caller(lupa.lua53), _runtime_caller(lupa.lua54), _runtime_caller(lupa), c]
    for f in callers:
        assert _basic_fight(f, 7) == _basic_fight(callers[0], 7)
        assert _basic_fight(f, 21) == _basic_fight(callers[0], 21)
