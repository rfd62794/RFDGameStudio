"""test_chimera_scrapyard.py — Chimera Scrapyard stage 1: rules, combat functions, balance."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

import pytest
import yaml

from studio.runtime import load_game

pytestmark = pytest.mark.chimera_scrapyard

GAME_DIR = Path(__file__).parent.parent / "games" / "chimera_scrapyard"
WILDS_DIR = Path(__file__).parent.parent / "games" / "chimera_wilds"
LIMBS = ("left_arm", "right_arm", "left_leg", "right_leg")
SLOTS = ("head", "chest") + LIMBS


@pytest.fixture(scope="module")
def session():
    return load_game("chimera_scrapyard", seed=42)


def _greedy(call, state):
    parts = state["player"]["parts"]
    usable = [s for s in LIMBS if parts[s]["health"] > 0 and parts[s]["power"] > 0]
    return max(usable, key=lambda s: parts[s]["power"])


def _play(call, seed):
    state = call("begin_fight", call("new_run", seed))
    log = []
    while state["phase"] == "fight":
        res = call("take_turn", state, _greedy(call, state), "chest")
        state = res["state"]
        log.append(res["events"])
    return state, log


def test_game_loads_and_files_exist(session) -> None:
    for name in ("data.yaml", "ui.yaml", "logic.lua", "systems.yaml", "VERSION"):
        assert (GAME_DIR / name).exists()
    assert session.files.data["game"]["id"] == "chimera_scrapyard"


def test_parts_match_chimera_wilds_plus_health() -> None:
    mine = yaml.safe_load((GAME_DIR / "data.yaml").read_text(encoding="utf-8"))
    wilds = yaml.safe_load((WILDS_DIR / "data.yaml").read_text(encoding="utf-8"))
    assert mine["part_slots"] == wilds["part_slots"]
    assert len(mine["parts"]) == len(wilds["parts"])
    for a, b in zip(mine["parts"], wilds["parts"]):
        assert a["health"] > 0
        assert {k: v for k, v in a.items() if k != "health"} == b


def test_logic_part_table_matches_data(session) -> None:
    data = {p["id"]: p for p in session.files.data["parts"]}
    state = session.executor.call("new_run", 1)
    seen = set()
    for seed in range(40):
        foe = session.executor.call("generate_foe", {**state, "seed": seed})
        for slot, part in foe["parts"].items():
            seen.add(part["id"])
            d = data[part["id"]]
            assert part["slot"] == slot == d["slot"]
            for k in ("health", "accuracy", "endurance", "power", "speed", "name"):
                assert part[k] == d[k]
            assert part["max_health"] == d["health"]
    for part in state["player"]["parts"].values():
        seen.add(part["id"])
    assert seen == set(data)


# ---- combat functions -------------------------------------------------------


def test_calculate_damage(session) -> None:
    c = session.executor.call
    assert c("calculate_damage", {"attack_power": 30}, {"armor": 10}) == {
        "raw_damage": 30, "blocked": 10, "penetrated": 20}
    r = c("calculate_damage", {"attack_power": 5}, {"armor": 8, "defense_rating": 4})
    assert r == {"raw_damage": 5, "blocked": 5, "penetrated": 0}
    assert c("calculate_damage", {"attack_power": 7}, {}) == {
        "raw_damage": 7, "blocked": 0, "penetrated": 7}


def test_apply_damage_is_pure(session) -> None:
    c = session.executor.call
    part = {"id": "p", "health": 20, "max_health": 20, "armor": 1}
    out = c("apply_damage", part, 8)
    assert out["health"] == 12 and out["is_destroyed"] is False
    assert out["max_health"] == 20 and out["id"] == "p"
    assert part == {"id": "p", "health": 20, "max_health": 20, "armor": 1}
    dead = c("apply_damage", part, 99)
    assert dead["health"] == 0 and dead["is_destroyed"] is True
    assert c("apply_damage", part, -5)["health"] == 20


def test_resolve_hit_deterministic_and_seeded(session) -> None:
    c = session.executor.call
    a, d = {"accuracy": 50, "speed": 20}, {"agility": 10, "speed": 8}
    first = c("resolve_hit", a, d, 123)
    assert c("resolve_hit", a, d, 123) == first
    assert first["chance"] == 43
    assert set(("hit", "glancing")) <= set(first)
    outcomes = [c("resolve_hit", a, d, s) for s in range(1, 501)]
    assert len({o["roll"] for o in outcomes}) > 50
    hits = sum(o["hit"] for o in outcomes)
    assert 0.33 * 500 < hits < 0.53 * 500
    assert all(o["glancing"] <= o["hit"] for o in outcomes)
    assert any(o["glancing"] for o in outcomes)
    # chance is clamped
    assert c("resolve_hit", {"accuracy": 500}, {}, 1)["chance"] == 95
    assert c("resolve_hit", {"accuracy": 0}, {"agility": 50}, 1)["chance"] == 5


def test_resolve_hit_ignores_global_rng(session) -> None:
    c = session.executor.call
    a, d = {"accuracy": 50}, {"agility": 0}
    rolls = {c("resolve_hit", a, d, 77)["roll"] for _ in range(20)}
    assert len(rolls) == 1


# ---- game rules -------------------------------------------------------------


def test_new_run(session) -> None:
    st = session.executor.call("new_run", 5)
    assert set(st["player"]["parts"]) == set(SLOTS)
    assert [st["player"]["parts"][s]["id"] for s in SLOTS] == [
        "head_basic", "chest_basic", "arm_basic", "arm_pile", "leg_basic", "leg_sprint"]
    assert not st["bag"]["items"]
    assert st["seed"] == 5


def test_generate_foe_deterministic_and_pure(session) -> None:
    c = session.executor.call
    st = c("new_run", 9)
    before = dict(st)
    foe = c("generate_foe", st)
    assert foe == c("generate_foe", st)
    assert st == before
    assert set(foe["parts"]) == set(SLOTS)
    other = [c("generate_foe", c("new_run", s)) for s in range(30)]
    assert len({str({k: v["id"] for k, v in f["parts"].items()}) for f in other}) > 3


def test_preview_attack(session) -> None:
    c = session.executor.call
    st = c("begin_fight", c("new_run", 3))
    pv = c("preview_attack", st, "right_arm", "chest")
    assert 5 <= pv["hit_chance"] <= 95
    assert pv["damage"] >= 0 and pv["glancing_damage"] == pv["damage"] // 2
    assert pv == c("preview_attack", st, "right_arm", "chest")
    assert "error" in c("preview_attack", st, "head", "chest")
    assert "error" in c("preview_attack", c("new_run", 3), "right_arm", "chest")


def test_take_turn_does_not_mutate_and_is_deterministic(session) -> None:
    c = session.executor.call
    st = c("begin_fight", c("new_run", 11))
    snapshot = yaml.safe_dump(st)
    r1 = c("take_turn", st, "right_arm", "chest")
    assert yaml.safe_dump(st) == snapshot
    assert c("take_turn", st, "right_arm", "chest") == r1
    assert r1["state"]["turn_no"] == 1
    assert r1["events"][0]["type"] == "attack" and r1["events"][0]["side"] == "player"


def test_invalid_turns_return_same_state(session) -> None:
    c = session.executor.call
    st = c("begin_fight", c("new_run", 11))
    for args in (("head", "chest"), ("right_arm", "nope")):
        r = c("take_turn", st, *args)
        assert r["state"] == st and r["events"][0]["type"] == "invalid"
    idle = c("new_run", 1)
    assert c("take_turn", idle, "right_arm", "chest")["events"][0]["type"] == "invalid"


def test_destroyed_part_cannot_attack(session) -> None:
    c = session.executor.call
    st = c("begin_fight", c("new_run", 11))
    st["player"]["parts"]["right_arm"]["health"] = 0
    st["player"]["parts"]["right_arm"]["is_destroyed"] = True
    r = c("take_turn", st, "right_arm", "chest")
    assert r["events"][0]["type"] == "invalid"
    st["foe"]["parts"]["left_leg"]["health"] = 0
    assert c("take_turn", st, "left_arm", "left_leg")["events"][0]["type"] == "invalid"


def test_fight_ends_when_no_limb_can_attack(session) -> None:
    c = session.executor.call
    st = c("begin_fight", c("new_run", 11))
    for s in LIMBS:
        st["foe"]["parts"][s]["health"] = 0
        st["foe"]["parts"][s]["is_destroyed"] = True
    st["foe"]["parts"]["left_arm"]["health"] = 1
    st["foe"]["parts"]["left_arm"]["is_destroyed"] = False
    st["player"]["parts"]["chest"]["health"] = 10 ** 6
    for seed in range(1, 200):
        st["seed"] = seed
        r = c("take_turn", st, "right_arm", "left_arm")
        if r["events"][0]["hit"]:
            assert r["state"]["phase"] == "won"
            assert r["events"][-1] == {"type": "fight_over", "result": "won"}
            return
    pytest.fail("never hit")


def test_player_loses_when_chest_destroyed(session) -> None:
    c = session.executor.call
    st = c("begin_fight", c("new_run", 11))
    st["player"]["parts"]["chest"]["health"] = 1
    for s in ("left_arm", "right_arm", "left_leg", "right_leg"):
        st["player"]["parts"][s]["health"] = 0
        st["player"]["parts"][s]["is_destroyed"] = True
    st["player"]["parts"]["left_arm"].update(health=40, is_destroyed=False)
    st["foe"]["parts"]["chest"]["health"] = 10 ** 6
    seen = False
    for seed in range(1, 300):
        st["seed"] = seed
        r = c("take_turn", st, "left_arm", "head")
        if r["state"]["phase"] == "lost":
            seen = True
            assert r["events"][-1]["result"] == "lost"
            break
    assert seen


def test_full_fight_salvage_equip_deterministic(session) -> None:
    c = session.executor.call
    seed = next(s for s in range(200) if _play(c, s)[0]["phase"] == "won")
    won, log = _play(c, seed)
    assert (won, log) == _play(c, seed)
    assert won["phase"] == "won"
    assert any(e["type"] == "fight_over" for e in log[-1])

    slot = next(s for s in LIMBS if won["foe"]["parts"][s]["health"] > 0)
    foe_part = won["foe"]["parts"][slot]
    after = c("salvage", won, slot)
    ids = [i["id"] for i in after["bag"]["items"]]
    assert ids == [foe_part["id"]]
    assert not won["bag"]["items"]
    assert c("salvage", after, slot) == after  # once per fight

    old_id = after["player"]["parts"][foe_part["slot"]]["id"]
    equipped = c("equip", after, foe_part["id"])
    assert equipped["player"]["parts"][foe_part["slot"]]["id"] == foe_part["id"]
    assert equipped["player"]["parts"][foe_part["slot"]]["health"] == foe_part["max_health"]
    assert [i["id"] for i in equipped["bag"]["items"]] == [old_id]
    assert c("equip", after, foe_part["id"]) == equipped
    assert c("equip", after, "not_in_bag") == after

    nxt = c("begin_fight", equipped)
    assert nxt["fight_no"] == 2 and nxt["phase"] == "fight"


def test_salvage_rules(session) -> None:
    c = session.executor.call
    fighting = c("begin_fight", c("new_run", 4))
    assert c("salvage", fighting, "left_arm") == fighting
    won = dict(fighting, phase="won")
    won["foe"] = yaml.safe_load(yaml.safe_dump(fighting["foe"]))
    won["foe"]["parts"]["left_arm"]["health"] = 0
    won["foe"]["parts"]["left_arm"]["is_destroyed"] = True
    assert c("salvage", won, "left_arm") == won  # destroyed parts cannot be taken


def test_balance_greedy_win_rate(session) -> None:
    c = session.executor.call
    wins = sum(_play(c, seed)[0]["phase"] == "won" for seed in range(1000))
    print(f"greedy win rate over 1000 fights: {wins / 10:.1f}%")
    assert 400 <= wins <= 700
