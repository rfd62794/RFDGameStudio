"""test_chimera_scrapyard.py — Chimera Scrapyard stage 1b: moves, skills, part and core health, balance."""

import json
import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

import pytest
import yaml

from studio.runtime import load_game

pytestmark = pytest.mark.chimera_scrapyard

GAME_DIR = Path(__file__).parent.parent / "games" / "chimera_scrapyard"
WILDS_DIR = Path(__file__).parent.parent / "games" / "chimera_wilds"
PINNED = json.loads((Path(__file__).parent / "fixtures" / "chimera_scrapyard_pinned.json").read_text(encoding="utf-8"))
LIMBS = ("left_arm", "right_arm", "left_leg", "right_leg")
SLOTS = ("head", "chest") + LIMBS
DATA = yaml.safe_load((GAME_DIR / "data.yaml").read_text(encoding="utf-8"))
PART_DATA = {p["id"]: p for p in DATA["parts"]}
BATTLE = DATA["battle"]
MOD = 2 ** 31


@pytest.fixture(scope="module")
def session():
    return load_game("chimera_scrapyard", seed=42)


@pytest.fixture(scope="module")
def c(session):
    return session.executor.call


# ---- helpers ----------------------------------------------------------------------


def _greedy(c, state):
    """Highest hit chance x (part + core damage) over usable attack moves; first wins ties.
    The signature-era strategy the pinned fights were recorded with: it never picks a
    rq-2 Basic, so the immutable fixture replays exactly. Slice tests exercise basics."""
    best = None
    for m in c("list_moves", state, "player"):
        if not m["usable"] or m["power"] <= 0 or m.get("basic"):
            continue
        for t in c("list_targets", state, m["id"]):
            if t["allowed"]:
                v = t["hit_chance"] * (t["part_damage"] + t["core_damage"])
                if best is None or v > best[0]:
                    best = (v, m["id"], t["target"])
    return best[1], best[2]


def _play(c, seed, strategy=_greedy):
    state = c("begin_fight", c("new_run", seed))["state"]
    log, used = [], Counter()
    while state["phase"] == "fight":
        action, target = strategy(c, state)
        used[action] += 1
        res = c("take_turn", state, action, target)
        state = res["state"]
        log.append(res["events"])
    return state, log, used


def _part(part_id):
    d = PART_DATA[part_id]
    p = {k: v for k, v in d.items() if k not in ("price", "description", "health")}
    p.update(health=d["health"], max_health=d["health"], is_destroyed=False)
    p["uses"] = {m["id"]: m["uses"] for m in DATA["moves"] if m["part"] == part_id}
    return p


def _fight(c, seed=1, foe=None, player=None):
    """A fight in progress with chosen parts ({slot: part_id}); cores follow the chest."""
    st = c("begin_fight", c("new_run", seed))["state"]
    for side, ids in (("foe", foe), ("player", player)):
        for slot, pid in (ids or {}).items():
            st[side]["parts"][slot] = _part(pid)
        chest = st[side]["parts"]["chest"]
        st[side]["core_max"] = st[side]["core"] = BATTLE["core_base"] + chest["endurance"]
    return st


def _hits(events, side):
    return [e for e in events if e["type"] == "part_damage" and e["side"] == side]


def _first_hit(c, state, action, target, victim="foe", tries=300):
    """Re-seed until the acting side's move lands; returns (seed, result)."""
    for seed in range(1, tries):
        st = dict(state, seed=seed)
        res = c("take_turn", st, action, target)
        if any(e["type"] in ("part_damage", "core_damage") and e["side"] == victim and e.get("source") != "recoil"
               for e in res["events"]):
            return seed, res
    pytest.fail("never hit")


_SER = {}


def _serialiser(session):
    key = id(session.executor)
    if key not in _SER:
        _SER[key] = session.executor._lua.eval(
            """
            (function()
              local ser
              ser = function(x)
                if type(x) ~= "table" then return type(x) .. ":" .. tostring(x) end
                local keys = {}
                for k in pairs(x) do keys[#keys + 1] = k end
                table.sort(keys, function(a, b) return tostring(a) < tostring(b) end)
                local out = {}
                for _, k in ipairs(keys) do out[#out + 1] = tostring(k) .. "=" .. ser(x[k]) end
                return "{" .. table.concat(out, ",") .. "}"
              end
              return ser
            end)()
            """
        )
    return _SER[key]


def _call_watching_mutation(session, fn, *args):
    """Call a Lua function on Lua tables and report whether it changed any of them in place."""
    ex = session.executor
    ser = _serialiser(session)
    lua_args = [ex._to_lua(a) for a in args]
    before = [ser(a) for a in lua_args]
    result = ex._lua.globals()[fn](*lua_args)
    after = [ser(a) for a in lua_args]
    return result, before != after


# ---- files and data -----------------------------------------------------------------


def test_game_loads_and_files_exist(session) -> None:
    for name in ("data.yaml", "ui.yaml", "logic.lua", "content.lua", "systems.yaml", "VERSION"):
        assert (GAME_DIR / name).exists()
    assert session.files.data["game"]["id"] == "chimera_scrapyard"


def test_scrap_pool_parts_match_chimera_wilds_plus_health() -> None:
    mine = yaml.safe_load((GAME_DIR / "data.yaml").read_text(encoding="utf-8"))
    wilds = yaml.safe_load((WILDS_DIR / "data.yaml").read_text(encoding="utf-8"))
    assert mine["part_slots"] == wilds["part_slots"]
    scrap = [p for p in mine["parts"] if p.get("pool") == "scrap"]
    assert len(scrap) == len(wilds["parts"])
    for a, b in zip(scrap, wilds["parts"]):
        assert a["health"] > 0
        for k, v in b.items():
            assert a[k] == v


def test_logic_part_table_matches_data(session) -> None:
    scrap_ids = {p["id"] for p in session.files.data["parts"] if p.get("pool") == "scrap"}
    data = {p["id"]: p for p in session.files.data["parts"]}
    state = session.executor.call("new_run", 1)
    seen = set()
    for seed in range(40):
        foe = session.executor.call("generate_foe", {**state, "seed": seed})
        for slot, part in foe["parts"].items():
            assert part["id"] in scrap_ids
            seen.add(part["id"])
            d = data[part["id"]]
            assert part["slot"] == slot == d["slot"]
            for k in ("health", "accuracy", "endurance", "power", "speed", "name"):
                assert part[k] == d[k]
            assert part["max_health"] == d["health"]
    for part in state["player"]["parts"].values():
        seen.add(part["id"])
    assert seen == scrap_ids


def test_story_run_has_a_full_build_with_the_right_arm_destroyed(c) -> None:
    state = c("story_run", 9)
    assert state["phase"] == "idle"
    assert set(state["player"]["parts"]) == set(SLOTS)
    arm = state["player"]["parts"]["right_arm"]
    assert arm["id"] == "arm_pile"
    assert arm["health"] == 0 and arm["max_health"] == PART_DATA["arm_pile"]["health"]
    assert arm["is_destroyed"] is True
    assert state["story"]["right_arm_missing"] is True


def test_story_fight_uses_the_fixed_foe_part_lists(c) -> None:
    state = c("story_run", 9)
    expected = {
        "clank": {
            "head": "head_iron", "chest": "chest_heavy",
            "left_arm": "arm_grab", "right_arm": "arm_pile",
            "left_leg": "leg_stomp", "right_leg": "leg_sprint",
        },
        "zip": {slot: f"Quicksilver_{slot}" for slot in SLOTS},
        "queen": {slot: f"Trueflame_{slot}" for slot in SLOTS},
    }
    tuning = {
        "clank": (45, 45, 50),
        "zip": (65, 60, 65),
        "queen": (60, 50, 60),
    }
    for foe_id, build in expected.items():
        result = c("story_fight", state, foe_id)
        fight = result["state"]
        assert result["events"] == [{"type": "fight_begin", "fight_no": 1, "story_foe": foe_id}]
        assert fight["phase"] == "fight" and fight["foe"]["story_id"] == foe_id
        assert {slot: fight["foe"]["parts"][slot]["id"] for slot in SLOTS} == build
        health_pct, power_pct, core_pct = tuning[foe_id]
        for slot in SLOTS:
            part = fight["foe"]["parts"][slot]
            assert part["health"] == part["max_health"]
            assert part["max_health"] == max(1, PART_DATA[part["id"]]["health"] * health_pct // 100)
        core = BATTLE["core_base"] + PART_DATA[build["chest"]]["endurance"]
        assert fight["foe"]["core"] == fight["foe"]["core_max"] == max(1, core * core_pct // 100)
        # The foe's own brand set bonus is inside the tuning: the net lift on
        # the moves it lands is power_pct of their power, not more.
        assert fight["foe"]["power_bonus_pct"] + fight["foe"]["set_power_pct"] == power_pct - 100
        arm = fight["player"]["parts"]["right_arm"]
        assert arm["health"] == 0 and arm["is_destroyed"] is True
        assert state["phase"] == "idle" and "foe" not in state


def test_story_take_part_gives_a_whole_arm_that_later_fights_keep(c) -> None:
    fight = c("story_fight", c("story_run", 9), "clank")["state"]
    refused = c("story_take_part", fight, "arm_pile")
    assert refused["events"][0]["type"] == "invalid"
    fight["phase"] = "won"
    taken = c("story_take_part", fight, "arm_pile")
    state = taken["state"]
    arm = state["player"]["parts"]["right_arm"]
    assert taken["events"] == [{"type": "story_part", "slot": "right_arm", "id": "arm_pile"}]
    assert arm["id"] == "arm_pile"
    assert arm["health"] == arm["max_health"] and arm["is_destroyed"] is False
    assert state["story"]["right_arm_missing"] is False
    assert fight["player"]["parts"]["right_arm"]["health"] == 0
    assert fight["player"]["parts"]["right_arm"]["is_destroyed"] is True
    next_fight = c("story_fight", state, "zip")["state"]
    arm = next_fight["player"]["parts"]["right_arm"]
    assert arm["id"] == "arm_pile"
    assert arm["health"] == arm["max_health"] and arm["is_destroyed"] is False


def test_a_fixed_foes_hits_land_at_exactly_the_tuned_power(c) -> None:
    """Real take_turn events: Zip's and Queen's hits are their move's power at
    exactly the tuned net power_pct — the brand set bonus is inside the tuning,
    never added on top of it."""
    move_power = {m["id"]: m["power"] for m in DATA["moves"]}
    for foe_id, power_pct in (("zip", 60), ("queen", 50)):
        fight = c("story_fight", c("story_run", 9), foe_id)["state"]
        set_pct = fight["foe"]["set_power_pct"]
        assert set_pct > 0  # else the exact check below could not tell the two apart
        action, target = _greedy(c, fight)
        armor_bonus = fight["player"].get("armor_bonus") or 0
        found = False
        for seed in range(1, 800):
            if found:
                break
            res = c("take_turn", dict(fight, seed=seed), action, target)
            foe_move = None
            for e in res["events"]:
                if e["type"] == "move" and e["side"] == "foe":
                    foe_move = e["id"]
                if e["type"] == "part_damage" and e["side"] == "foe":
                    break  # the foe is hurt now: a broken arm would halve its power
                if not (e["type"] == "part_damage" and e["side"] == "player" and foe_move
                        and not e.get("glancing") and e["slot"] != "core" and e["health"] > 0):
                    continue
                armor = fight["player"]["parts"][e["slot"]]["endurance"] // 4 + armor_bonus
                power = max(1, move_power[foe_move] * power_pct // 100)
                expected = max(1, power - min(power, armor))
                # the pre-fix reading: the set bonus stacked on the tuning
                wrong = max(1, move_power[foe_move] * (power_pct + set_pct) // 100)
                wrong = max(1, wrong - min(wrong, armor))
                if expected == wrong:
                    break  # a rounding coincidence: this hit cannot tell the two apart
                assert e["amount"] == expected
                assert e["amount"] != wrong
                found = True
                break
        assert found, f"{foe_id} never landed a clean hit that tells the two apart"


def test_story_fight_refuses_an_unknown_foe_or_a_fight_in_progress(c) -> None:
    state = c("story_run", 9)
    bad = c("story_fight", state, "nobody")
    assert bad["events"] == [{"type": "invalid", "action": "story_fight", "reason": "unknown story foe"}]
    fight = c("story_fight", state, "clank")["state"]
    again = c("story_fight", fight, "clank")
    assert again["events"] == [{"type": "invalid", "action": "story_fight", "reason": "fight in progress"}]


def test_every_part_has_one_or_two_moves_and_ids_are_unique() -> None:
    per_part = Counter(m["part"] for m in DATA["moves"])
    assert set(per_part) == set(PART_DATA)
    assert all(1 <= n <= 2 for n in per_part.values())
    ids = [m["id"] for m in DATA["moves"]] + [s["id"] for s in DATA["skills"]] + [BATTLE["ram"]["id"]]
    assert len(ids) == len(set(ids))
    for m in DATA["moves"]:
        assert set(m) >= {"id", "name", "kind", "power", "accuracy", "uses", "priority"}
        assert m["kind"] in ("strike", "shot", "guard", "utility")
    for pid, expect in {"head_basic": ["Headbutt"], "arm_grab": ["Pinch", "Hold"], "leg_sprint": ["Dash"]}.items():
        assert [m["name"] for m in DATA["moves"] if m["part"] == pid] == expect


def test_logic_moves_skills_and_battle_match_data(c) -> None:
    base = c("begin_fight", c("new_run", 1))["state"]
    want = {m["id"]: m for m in DATA["moves"]}
    seen = set()
    for pid, d in PART_DATA.items():
        st = _fight(c, 1, foe={d["slot"]: pid})
        for row in c("list_moves", st, "foe"):
            if row["id"] == "ram" or row["source_slot"] != d["slot"]:
                continue
            m = want[row["id"]]
            seen.add(m["id"])
            assert m["part"] == pid
            for k in ("name", "kind", "power", "accuracy", "priority"):
                assert row[k] == m[k], (m["id"], k)
            assert row["uses_max"] == row["uses_left"] == m["uses"]
            assert row.get("effect") == m.get("effect")
    assert seen == set(want)
    ram = c("list_moves", base, "player")[-1]
    for k in ("id", "name", "kind", "power", "accuracy", "priority"):
        assert ram[k] == BATTLE["ram"][k]
    assert ram["source_slot"] == "core" and ram["uses_max"] == BATTLE["ram"]["uses"] == -1

    for skill in DATA["skills"]:
        st = dict(c("new_run", 1), unlocked=[s["id"] for s in DATA["skills"]])
        st = c("set_skills", st, [skill["id"]])["state"]
        row = c("list_skills", st)[0]
        assert (row["id"], row["name"], row["kind"]) == (skill["id"], skill["name"], skill["kind"])
        assert (row["uses_max"], row["cost"], row["power"]) == (skill["uses"], skill["cost"], skill["value"])
    assert base["turn_limit"] == BATTLE["turn_limit"]
    assert c("status", base, "player")["core_max"] == BATTLE["core_base"] + PART_DATA["chest_basic"]["endurance"]


# ---- combat functions ---------------------------------------------------------------


def test_calculate_damage(c) -> None:
    assert c("calculate_damage", {"attack_power": 30}, {"armor": 10}) == {
        "raw_damage": 30, "blocked": 10, "penetrated": 20}
    r = c("calculate_damage", {"attack_power": 5}, {"armor": 8, "defense_rating": 4})
    assert r == {"raw_damage": 5, "blocked": 5, "penetrated": 0}
    assert c("calculate_damage", {"attack_power": 7}, {}) == {
        "raw_damage": 7, "blocked": 0, "penetrated": 7}


def test_apply_damage_is_pure(c) -> None:
    part = {"id": "p", "health": 20, "max_health": 20, "armor": 1}
    out = c("apply_damage", part, 8)
    assert out["health"] == 12 and out["is_destroyed"] is False
    assert out["max_health"] == 20 and out["id"] == "p"
    assert part == {"id": "p", "health": 20, "max_health": 20, "armor": 1}
    dead = c("apply_damage", part, 99)
    assert dead["health"] == 0 and dead["is_destroyed"] is True
    assert c("apply_damage", part, -5)["health"] == 20


def test_resolve_hit_deterministic_and_seeded(c) -> None:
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
    assert c("resolve_hit", {"accuracy": 500}, {}, 1)["chance"] == 95
    assert c("resolve_hit", {"accuracy": 0}, {"agility": 50}, 1)["chance"] == 5


def test_resolve_hit_ignores_global_rng(c) -> None:
    rolls = {c("resolve_hit", {"accuracy": 50}, {"agility": 0}, 77)["roll"] for _ in range(20)}
    assert len(rolls) == 1


# ---- web determinism: pinned values, also checked on fengari (ts/tests/test_chimera_scrapyard_determinism.ts) ---


def _ref_mix(a, b):
    x = (a * 1103515245 + b * 12345 + 54321) % MOD
    for _ in range(2):
        x = (x * 1103515245 + 12345) % MOD
    return x


def _ref_roll(seed):
    x = seed % MOD
    for _ in range(3):
        x = (x * 1103515245 + 12345) % MOD
    return (x // 65536) % 100 + 1


def test_pinned_seed_arithmetic_matches_exact_integer_math(c) -> None:
    for a, b, want in PINNED["lcg_mix"]:
        assert c("lcg_mix", a, b) == want == _ref_mix(a, b)
    for x, want in PINNED["lcg_next"]:
        assert c("lcg_next", x) == want == (x * 1103515245 + 12345) % MOD
    for seed, roll, hit, glancing in PINNED["resolve_hit"]:
        r = c("resolve_hit", {"accuracy": 50, "speed": 0}, {"agility": 0, "speed": 0}, seed)
        assert (r["roll"], r["hit"], r["glancing"]) == (roll, hit, glancing)
        assert roll == _ref_roll(seed)
    assert any(a * 1103515245 >= 2 ** 53 or b * 12345 >= 2 ** 31 for a, b, _ in PINNED["lcg_mix"])


def test_pinned_foes_and_whole_fights(c) -> None:
    for seed, ids in PINNED["foes"]:
        foe = c("generate_foe", c("new_run", seed))
        assert [foe["parts"][s]["id"] for s in SLOTS_ORDER] == ids
    for want in PINNED["fights"]:
        state, log, _ = _play(c, want["seed"])
        got = {
            "seed": want["seed"], "phase": state["phase"], "reason": state["result_reason"],
            "turns": state["turn_no"], "player_core": state["player"]["core"], "foe_core": state["foe"]["core"],
            "foe_parts": [state["foe"]["parts"][s]["id"] for s in SLOTS_ORDER],
        }
        assert {k: got[k] for k in got} == {k: want[k] for k in got}
        assert [[e["type"] + ("!" if e.get("glancing") else "") for e in ev[1:]] for ev in log] == want["event_types"]


SLOTS_ORDER = ("head", "chest", "left_arm", "right_arm", "left_leg", "right_leg")


# ---- run setup ----------------------------------------------------------------------


def test_new_run(c) -> None:
    st = c("new_run", 5)
    assert set(st["player"]["parts"]) == set(SLOTS)
    assert [st["player"]["parts"][s]["id"] for s in SLOTS_ORDER] == [
        "head_basic", "chest_basic", "arm_basic", "arm_pile", "leg_basic", "leg_sprint"]
    assert not st["bag"]["items"]
    assert st["seed"] == 5 and st["phase"] == "idle"
    assert st["turn_limit"] == BATTLE["turn_limit"]
    assert st["unlocked"] == ["patch", "overclock"]
    assert st["player"]["skills"]["equipped"] == ["patch", "overclock"]


def test_generate_foe_deterministic_and_does_not_mutate(session, c) -> None:
    st = c("new_run", 9)
    foe = c("generate_foe", st)
    assert foe == c("generate_foe", st)
    _, mutated = _call_watching_mutation(session, "generate_foe", st)
    assert not mutated
    assert set(foe["parts"]) == set(SLOTS)
    assert foe["core_max"] == foe["core"] == BATTLE["core_base"] + foe["parts"]["chest"]["endurance"]
    assert foe["exposed"] is False
    other = [c("generate_foe", c("new_run", s)) for s in range(30)]
    assert len({str({k: v["id"] for k, v in f["parts"].items()}) for f in other}) > 3


def test_purity_check_can_fail() -> None:
    probe = load_game("chimera_scrapyard", seed=1)
    probe.executor._lua.execute("function sneaky(state) state.turn_no = state.turn_no + 1 return state end")
    _, mutated = _call_watching_mutation(probe, "sneaky", {"turn_no": 0, "player": {"core": 1}})
    assert mutated


def test_rules_functions_do_not_mutate_their_arguments(session, c) -> None:
    fight = c("begin_fight", c("new_run", 11))["state"]
    won = _won_state(c)
    calls = [
        ("begin_fight", [c("new_run", 3)]),
        ("begin_fight", [fight]),
        ("list_moves", [fight, "player"]), ("list_moves", [fight, "foe"]),
        ("list_skills", [fight]),
        ("list_targets", [fight, "rake"]), ("list_targets", [fight, "patch"]), ("list_targets", [fight, "nope"]),
        ("status", [fight, "player"]), ("status", [fight, "foe"]),
        ("fight_status", [fight]), ("fight_status", [won]),
        ("take_turn", [fight, "rake", "chest"]), ("take_turn", [fight, "rake", "core"]),
        ("take_turn", [fight, "ram", "head"]), ("take_turn", [fight, "overclock", "chest"]),
        ("set_skills", [won, ["patch"]]),
        ("salvage", [won, "left_arm"]), ("salvage", [fight, "left_arm"]),
        ("equip", [won, "nope"]),
    ]
    for fn, args in calls:
        _, mutated = _call_watching_mutation(session, fn, *args)
        assert not mutated, (fn, args[1:])
    taken = c("salvage", won, "left_arm")["state"]
    for fn, args in (("equip", [taken, c("fight_status", taken)["bag"][0]]), ("set_skills", [taken, ["overclock"]])):
        _, mutated = _call_watching_mutation(session, fn, *args)
        assert not mutated, fn


def _won_state(c, seed=11):
    """A won fight with the foe's left arm intact and its chest destroyed."""
    st = c("begin_fight", c("new_run", seed))["state"]
    st["foe"]["core"] = 0
    st["phase"] = "won"
    st["wins"] = 1
    st["foe"]["parts"]["left_arm"] = _part("arm_grab")
    st["foe"]["parts"]["head"].update(health=0, is_destroyed=True)
    return st


# ---- reading the rules ----------------------------------------------------------------


def test_list_moves_shape_and_usability(c) -> None:
    st = c("begin_fight", c("new_run", 3))["state"]
    rows = c("list_moves", st, "player")
    assert [r["id"] for r in rows] == [
        "head_basic_bonk", "headbutt", "chest_basic_bump", "shore_up",
        "arm_basic_swat", "rake", "arm_pile_swat", "piston_slam",
        "leg_basic_boot", "kick", "leg_sprint_boot", "dash", "ram"]
    for r in rows:
        assert set(r) >= {"id", "name", "source_slot", "kind", "uses_left", "uses_max", "power", "accuracy", "usable"}
        assert ("reason" in r) == (not r["usable"])
    usable = {r["id"]: r["usable"] for r in rows}
    assert usable["rake"] and usable["ram"] and not usable["shore_up"]
    assert [r["reason"] for r in rows if r["id"] == "shore_up"] == ["nothing to repair"]
    assert not c("list_moves", c("new_run", 3), "nobody")
    foe_rows = c("list_moves", st, "foe")
    assert foe_rows[-1]["id"] == "ram" and len(foe_rows) >= 7
    assert all(r["usable"] is False and r["reason"] == "no fight in progress"
               for r in c("list_moves", c("new_run", 3), "player"))
    assert not c("list_moves", c("new_run", 3), "foe")


def test_destroyed_part_loses_its_moves(c) -> None:
    st = c("begin_fight", c("new_run", 11))["state"]
    st["player"]["parts"]["right_arm"].update(health=0, is_destroyed=True)
    row = next(r for r in c("list_moves", st, "player") if r["id"] == "piston_slam")
    assert row["usable"] is False and row["reason"] == "part destroyed"
    res = c("take_turn", st, "piston_slam", "chest")
    assert res["state"] == st and res["events"][0]["reason"] == "part destroyed"


def test_list_targets_covers_every_slot_and_the_core(c) -> None:
    st = c("begin_fight", c("new_run", 3))["state"]
    rows = c("list_targets", st, "rake")
    assert [r["target"] for r in rows] == list(SLOTS_ORDER) + ["core"]
    for r in rows[:-1]:
        assert r["allowed"] and 5 <= r["hit_chance"] <= 95 and r["part_damage"] > 0
        assert r["glance_chance"] == r["hit_chance"] - (r["hit_chance"] * 4) // 5
    core = rows[-1]
    assert core["allowed"] is False and core["reason"] == "core not exposed" and core["core_damage"] == 0
    assert rows == c("list_targets", st, "rake")
    self_rows = c("list_targets", _fight(c, 3, foe={"head": "head_iron"}), "ram")
    assert len(self_rows) == 7


# ---- damage arithmetic ----------------------------------------------------------------


def test_part_damage_passes_twenty_percent_to_the_core(c) -> None:
    st = _fight(c, 5, foe={"head": "head_basic", "chest": "chest_basic", "left_arm": "arm_basic"})
    rake = next(m for m in DATA["moves"] if m["id"] == "rake")
    row = next(r for r in c("list_targets", st, "rake") if r["target"] == "left_arm")
    armor = PART_DATA["arm_basic"]["endurance"] // 4
    dmg = rake["power"] - armor
    assert row["part_damage"] == dmg < PART_DATA["arm_basic"]["health"]
    assert row["core_damage"] == dmg * BATTLE["pass_pct"] // 100


def test_chest_passes_fifty_percent(c) -> None:
    st = _fight(c, 5, foe={"chest": "chest_basic"})
    rake = next(m for m in DATA["moves"] if m["id"] == "rake")
    row = next(r for r in c("list_targets", st, "rake") if r["target"] == "chest")
    dmg = rake["power"] - PART_DATA["chest_basic"]["endurance"] // 4
    assert row["part_damage"] == dmg
    assert row["core_damage"] == dmg * BATTLE["chest_pass_pct"] // 100


def test_overflow_passes_in_full_and_destruction_costs_ten(c) -> None:
    st = _fight(c, 5, foe={"left_arm": "arm_basic"})
    st["foe"]["parts"]["left_arm"]["health"] = 4
    rake = next(m for m in DATA["moves"] if m["id"] == "rake")
    dmg = rake["power"] - PART_DATA["arm_basic"]["endurance"] // 4
    row = next(r for r in c("list_targets", st, "rake") if r["target"] == "left_arm")
    assert row["part_damage"] == 4
    overflow = dmg - 4
    assert row["core_damage"] == overflow + 4 * BATTLE["pass_pct"] // 100 + BATTLE["destroy_core_cost"]
    seed, res = _first_hit(c, st, "rake", "left_arm")
    ev = res["events"]
    glancing = next(e for e in ev if e["type"] == "part_damage" and e["side"] == "foe")["glancing"]
    if not glancing:
        first = next(i for i, e in enumerate(ev) if e["type"] == "part_damage" and e["side"] == "foe")
        assert [e["type"] for e in ev[first:first + 3]] == ["part_damage", "part_destroyed", "core_damage"]
        assert next(e for e in ev if e["type"] == "core_damage" and e["side"] == "foe")["amount"] == row["core_damage"]
        assert res["state"]["foe"]["core"] == st["foe"]["core"] - row["core_damage"]
        assert res["state"]["foe"]["parts"]["left_arm"]["is_destroyed"] is True


def test_actual_hit_events_match_the_preview(c) -> None:
    st = _fight(c, 5, foe={"head": "head_basic", "chest": "chest_basic", "left_arm": "arm_basic",
                           "right_arm": "arm_basic", "left_leg": "leg_basic", "right_leg": "leg_basic"})
    row = next(r for r in c("list_targets", st, "rake") if r["target"] == "chest")
    checked = 0
    for seed in range(1, 120):
        res = c("take_turn", dict(st, seed=seed), "rake", "chest")
        ev = res["events"]
        dealt = [e for e in _hits(ev, "foe") if e["slot"] == "chest"]
        if dealt and not dealt[0]["glancing"] and not any(e["type"] == "status_applied" and e["side"] == "foe"
                                                           for e in ev):
            assert dealt[0]["amount"] == row["part_damage"]
            assert next(e for e in ev if e["type"] == "core_damage" and e["side"] == "foe")["amount"] == row["core_damage"]
            checked += 1
    assert checked >= 3


def test_destroyed_chest_exposes_the_core_at_full_damage(c) -> None:
    st = _fight(c, 5, foe={"chest": "chest_basic"})
    st["foe"]["parts"]["chest"]["health"] = 1
    seed, res = _first_hit(c, st, "rake", "chest")
    ev = res["events"]
    after = res["state"]
    assert any(e["type"] == "part_destroyed" and e["slot"] == "chest" and e["side"] == "foe" for e in ev)
    assert {"type": "core_exposed", "side": "foe"} in ev
    assert after["foe"]["exposed"] is True
    rake = next(m for m in DATA["moves"] if m["id"] == "rake")
    row = next(r for r in c("list_targets", after, "rake") if r["target"] == "core")
    assert row["allowed"] and row["core_damage"] == rake["power"] and row["part_damage"] == 0
    seed, res = _first_hit(c, after, "rake", "core")
    assert [e for e in res["events"] if e["type"] == "core_damage" and e["side"] == "foe"][0]["amount"] in (
        rake["power"], max(1, rake["power"] // 2))


def test_core_hit_reaches_zero_and_wins(c) -> None:
    st = _fight(c, 5, foe={"chest": "chest_basic"})
    st["foe"]["parts"]["chest"].update(health=0, is_destroyed=True)
    st["foe"]["exposed"] = True
    st["foe"]["core"] = 1
    seed, res = _first_hit(c, st, "rake", "core")
    assert res["state"]["phase"] == "won" and res["state"]["foe"]["core"] == 0
    last = res["events"][-1]
    assert last["type"] == "fight_over" and last["result"] == "won" and last["reason"] == "core_destroyed"
    assert res["state"]["wins"] == 1


def test_a_dead_core_ends_the_turn_before_the_slower_side_acts(c) -> None:
    st = _fight(c, 5, foe={"chest": "chest_basic", "left_leg": "leg_basic", "right_leg": "leg_basic"})
    st["foe"]["parts"]["chest"].update(health=0, is_destroyed=True)
    st["foe"]["exposed"] = True
    st["foe"]["core"] = 1
    for seed in range(1, 200):
        res = c("take_turn", dict(st, seed=seed), "dash", "core")
        if res["state"]["phase"] == "won":
            moves = [e for e in res["events"] if e["type"] == "move"]
            assert moves[0]["side"] == "player" and [m["side"] for m in moves] == ["player"]
            return
    pytest.fail("never won")


def test_brace_halves_and_lock_adds_accuracy(c) -> None:
    st = _fight(c, 5)
    plain = next(r for r in c("list_targets", st, "rake") if r["target"] == "left_arm")
    st["foe"]["status"]["brace"] = 50
    braced = next(r for r in c("list_targets", st, "rake") if r["target"] == "left_arm")
    assert braced["part_damage"] == max(1, plain["part_damage"] * 50 // 100)
    st = _fight(c, 5)
    st["player"]["status"]["lock"] = 20
    locked = next(r for r in c("list_targets", st, "rake") if r["target"] == "left_arm")
    assert locked["hit_chance"] == min(95, plain["hit_chance"] + 20)


def test_brace_is_used_up_by_the_next_hit(c) -> None:
    st = _fight(c, 5, foe={"left_arm": "arm_basic"})
    st["foe"]["status"]["brace"] = 50
    seed, res = _first_hit(c, st, "rake", "left_arm")
    assert res["state"]["foe"]["status"]["brace"] == 0


def test_ram_always_works_and_recoils(c) -> None:
    st = _fight(c, 5)
    def recoils(res):
        return [e for e in res["events"] if e["type"] == "core_damage" and e["side"] == "player"
                and e["source"] == "recoil"]

    res = c("take_turn", st, "ram", "chest")
    assert [e["amount"] for e in recoils(res)] == [BATTLE["ram"]["recoil"]]
    low = dict(st, player=dict(st["player"], core=1))
    assert recoils(c("take_turn", low, "ram", "chest")) == []
    for slot in SLOTS:
        st["player"]["parts"][slot].update(health=0, is_destroyed=True)
    rows = c("list_moves", st, "player")
    assert [r["id"] for r in rows if r["usable"]] == ["ram"]
    assert any(r["allowed"] for r in c("list_targets", st, "ram"))


def test_move_uses_run_out(c) -> None:
    st = _fight(c, 5)
    st["player"]["parts"]["right_arm"]["uses"]["piston_slam"] = 1
    res = c("take_turn", st, "piston_slam", "chest")
    left = next(r for r in c("list_moves", res["state"], "player") if r["id"] == "piston_slam")
    assert left["uses_left"] == 0 and left["usable"] is False and left["reason"] == "no uses left"
    refused = c("take_turn", res["state"], "piston_slam", "chest")
    assert refused["state"] == res["state"]
    assert refused["events"] == [{"type": "invalid", "action": "piston_slam", "reason": "no uses left"}]
    assert next(r for r in c("list_moves", c("begin_fight", dict(res["state"], phase="won"))["state"], "player")
                if r["id"] == "piston_slam")["uses_left"] == 3


def test_hold_stops_a_limb_for_one_turn(c) -> None:
    st = _fight(c, 5, player={"left_arm": "arm_grab"}, foe={"left_arm": "arm_basic", "right_arm": "arm_basic"})
    for seed in range(1, 300):
        res = c("take_turn", dict(st, seed=seed), "hold", "left_arm")
        if any(e["type"] == "status_applied" and e["status"] == "held" and e["side"] == "foe" for e in res["events"]):
            after = res["state"]
            rows = {r["id"]: r for r in c("list_moves", after, "foe") if r["source_slot"] == "left_arm"}
            assert rows["rake"]["usable"] is False and rows["rake"]["reason"] == "limb held"
            assert c("status", after, "foe")["effects"]["held"] == ["left_arm"]
            later = c("take_turn", after, "kick", "chest")["state"]
            row = next(r for r in c("list_moves", later, "foe") if r["id"] == "rake")
            assert row.get("reason") != "limb held"
            return
    pytest.fail("hold never landed")


def test_stomp_can_stagger_and_dash_goes_first(c) -> None:
    st = _fight(c, 5, player={"left_leg": "leg_stomp"})
    for seed in range(1, 400):
        res = c("take_turn", dict(st, seed=seed), "stomp", "left_arm")
        if any(e["type"] == "status_applied" and e["status"] == "staggered" for e in res["events"]):
            assert c("status", res["state"], "foe")["effects"]["staggered"] is True
            break
    else:
        pytest.fail("never staggered")
    slow_player = _fight(c, 5, player={"left_leg": "leg_basic", "right_leg": "leg_sprint"},
                         foe={"left_leg": "leg_stomp", "right_leg": "leg_sprint"})
    slow_player["foe"]["parts"]["right_leg"]["uses"]["dash"] = 0
    firsts = Counter()
    for seed in range(1, 40):
        res = c("take_turn", dict(slow_player, seed=seed), "dash", "chest")
        firsts[next(e for e in res["events"] if e["type"] == "move")["side"]] += 1
    assert firsts["player"] == 39


def test_slower_side_goes_second_on_equal_priority(c) -> None:
    st = _fight(c, 5, foe={"left_leg": "leg_stomp", "right_leg": "leg_sprint"})
    st["foe"]["parts"]["right_leg"]["uses"]["dash"] = 0
    order = Counter()
    for seed in range(1, 40):
        res = c("take_turn", dict(st, seed=seed), "kick", "chest")
        moves = [e for e in res["events"] if e["type"] == "move"]
        foe_move = next((m for m in moves if m["side"] == "foe"), None)
        if foe_move and foe_move["id"] in ("stomp", "headbutt", "rake", "piston_slam", "ram", "kick", "pinch", "hold"):
            order[moves[0]["side"]] += 1
    assert order["foe"] > 0


# ---- skills -------------------------------------------------------------------------------


def test_patch_restores_fifteen_to_a_damaged_standing_part(c) -> None:
    st = _fight(c, 5)
    patch = next(s for s in DATA["skills"] if s["id"] == "patch")
    st["player"]["parts"]["left_arm"]["health"] = 20
    st["player"]["parts"]["head"]["health"] = 29
    rows = {r["target"]: r for r in c("list_targets", st, "patch")}
    assert rows["left_arm"]["allowed"] and rows["left_arm"]["heal"] == patch["value"]
    assert rows["chest"]["allowed"] is False and rows["chest"]["reason"] == "not damaged"
    assert rows["head"]["heal"] == 1
    res = c("take_turn", st, "patch", "left_arm")
    ev = next(e for e in res["events"] if e["type"] == "skill")
    assert ev["side"] == "player" and ev["id"] == "patch" and ev["clip"] == "skill"
    assert next(r for r in c("list_skills", res["state"]) if r["id"] == "patch")["uses_left"] == patch["uses"] - 1
    st["player"]["parts"]["left_arm"].update(health=0, is_destroyed=True)
    assert {r["target"]: r.get("reason") for r in c("list_targets", st, "patch")}["left_arm"] == "part destroyed"
    assert c("take_turn", st, "patch", "left_arm")["events"][0]["reason"] == "part destroyed"


def test_patch_is_capped_at_max_health(c) -> None:
    st = _fight(c, 5)
    st["player"]["parts"]["left_arm"]["health"] = 35
    checked = 0
    for seed in range(1, 60):
        res = c("take_turn", dict(st, seed=seed), "patch", "left_arm")
        if any(e["type"] == "part_damage" and e["side"] == "player" and e["slot"] == "left_arm" for e in res["events"]):
            continue
        heal = next(e for e in res["events"] if e["type"] == "status_applied" and e["status"] == "repair")
        assert heal["amount"] == 5 and res["state"]["player"]["parts"]["left_arm"]["health"] == 40
        checked += 1
    assert checked >= 10


def test_overclock_hits_harder_and_costs_core(c) -> None:
    st = _fight(c, 5)
    plain = next(r for r in c("list_targets", st, "piston_slam") if r["target"] == "left_arm")
    boosted = next(r for r in c("list_targets", st, "overclock") if r["target"] == "left_arm")
    assert boosted["allowed"] and boosted["hit_chance"] > 0
    cost = next(s for s in DATA["skills"] if s["id"] == "overclock")["cost"]
    res = c("take_turn", st, "overclock", "chest")
    paid = [e for e in res["events"] if e["type"] == "core_damage" and e["source"] == "skill_cost"]
    assert paid[0]["amount"] == cost and paid[0]["side"] == "player"
    st["player"]["core"] = cost
    row = next(r for r in c("list_skills", st) if r["id"] == "overclock")
    assert row["usable"] is False and row["reason"] == "core too low"


def test_overclock_beats_the_plain_move_it_boosts(c) -> None:
    st = _fight(c, 5, foe={"left_arm": "arm_basic"})
    for slot in ("right_arm", "left_leg", "right_leg", "head"):
        st["player"]["parts"][slot]["uses"] = {k: 0 for k in st["player"]["parts"][slot]["uses"]}
    rake = next(r for r in c("list_targets", st, "rake") if r["target"] == "left_arm")
    boosted = next(r for r in c("list_targets", st, "overclock") if r["target"] == "left_arm")
    assert boosted["part_damage"] > rake["part_damage"]


def test_set_skills_rules_and_unlocking(c) -> None:
    st = c("new_run", 7)
    assert [r["id"] for r in c("list_skills", st)] == ["patch", "overclock"]
    assert c("fight_status", st)["unlocked"] == ["patch", "overclock"]
    assert c("set_skills", st, ["reboot"])["events"][0]["reason"] == "skill locked"
    st = _won_state(c)
    st["wins"] = 0
    st["foe"]["core"] = 1
    st["phase"] = "fight"
    st["foe"]["parts"]["chest"].update(health=0, is_destroyed=True)
    st["foe"]["exposed"] = True
    seed, res = _first_hit(c, st, "rake", "core")
    done = res["state"]
    over = res["events"][-1]
    assert over["type"] == "fight_over" and over["result"] == "won" and over["unlocked"] == ["reboot"]
    assert "reboot" in done["unlocked"]
    swapped = c("set_skills", done, ["reboot", "patch"])
    assert [r["id"] for r in c("list_skills", swapped["state"])] == ["reboot", "patch"]
    assert swapped["events"][0]["type"] == "skills_set"
    fresh = c("begin_fight", swapped["state"])["state"]
    assert {r["id"]: r["uses_left"] for r in c("list_skills", fresh)} == {"reboot": 1, "patch": 2}


def test_reboot_restores_core_but_not_at_full_health(c) -> None:
    st = _fight(c, 5)
    st["unlocked"] = ["patch", "overclock", "reboot"]
    st["player"]["skills"] = {"equipped": ["reboot", "patch"], "uses": {"reboot": 1, "patch": 2}}
    row = next(r for r in c("list_skills", st) if r["id"] == "reboot")
    assert row["usable"] is False and row["reason"] == "core at full health"
    st["player"]["core"] = 50
    res = c("take_turn", st, "reboot", None)
    heal = next(e for e in res["events"] if e["type"] == "status_applied" and e["status"] == "restore")
    assert heal["amount"] == next(s for s in DATA["skills"] if s["id"] == "reboot")["value"]


# ---- phases, salvage and equip --------------------------------------------------------------


def test_begin_fight_phases(c) -> None:
    idle = c("new_run", 3)
    started = c("begin_fight", idle)
    assert started["state"]["phase"] == "fight" and started["state"]["fight_no"] == 1
    assert started["events"][0]["type"] == "fight_begin"
    again = c("begin_fight", started["state"])
    assert again["state"] == started["state"] and again["events"][0]["reason"] == "fight in progress"
    lost = dict(started["state"], phase="lost")
    assert c("begin_fight", lost)["events"][0]["reason"] == "run is over"
    won = dict(started["state"], phase="won")
    assert c("begin_fight", won)["state"]["fight_no"] == 2


def test_equip_and_salvage_are_refused_during_a_fight(c) -> None:
    st = _fight(c, 5)
    st["bag"] = {"items": [_part("arm_pile")]}
    st["player"]["parts"]["right_arm"]["health"] = 3
    res = c("equip", st, "arm_pile")
    assert res["state"] == st and res["events"][0] == {"type": "invalid", "action": "equip", "reason": "not between fights"}
    res = c("salvage", st, "left_arm")
    assert res["state"] == st and res["events"][0]["reason"] == "no win to salvage from"


def test_a_swapped_out_part_keeps_its_damage(c) -> None:
    st = _won_state(c)
    st["bag"] = {"items": [_part("arm_grab")]}
    st["player"]["parts"]["left_arm"]["health"] = 9
    res = c("equip", st, "arm_grab")
    new = res["state"]
    assert new["player"]["parts"]["left_arm"]["id"] == "arm_grab"
    bagged = new["bag"]["items"][0]
    assert bagged["id"] == "arm_basic" and bagged["health"] == 9
    assert res["events"][0] == {"type": "equip", "slot": "left_arm", "id": "arm_grab", "replaced": "arm_basic"}
    back = c("equip", new, "arm_basic")["state"]
    assert back["player"]["parts"]["left_arm"]["health"] == 9
    assert c("equip", st, "nope")["events"][0]["reason"] == "not in bag"


def test_no_free_healing_by_swapping_mid_fight(c) -> None:
    st = _fight(c, 5)
    st["bag"] = {"items": [_part("arm_basic")]}
    st["player"]["parts"]["left_arm"]["health"] = 1
    refused = c("equip", st, "arm_basic")
    assert refused["state"]["player"]["parts"]["left_arm"]["health"] == 1


def test_salvage_records_the_taken_slot_and_the_rules_list_what_is_left(c) -> None:
    won = _won_state(c)
    info = c("fight_status", won)
    assert info["phase"] == "won" and info["can_salvage"] and "head" not in info["salvageable"]
    assert "left_arm" in info["salvageable"] and info["can_begin_fight"] and not info["can_equip"]
    res = c("salvage", won, "left_arm")
    after = res["state"]
    assert res["events"] == [{"type": "salvage", "slot": "left_arm", "id": "arm_grab"}]
    assert after["salvaged"] is True and after["salvaged_slot"] == "left_arm"
    assert [i["id"] for i in after["bag"]["items"]] == ["arm_grab"]
    assert not won["bag"]["items"]
    info = c("fight_status", after)
    assert not info["salvageable"] and info["salvaged_slot"] == "left_arm" and info["can_equip"]
    assert c("salvage", after, "chest")["events"][0]["reason"] == "already salvaged"
    assert c("salvage", won, "head")["events"][0]["reason"] == "part destroyed"
    assert c("salvage", won, "nope")["events"][0]["reason"] == "invalid slot"


def test_fight_status_in_a_fight_shows_the_turn_limit(c) -> None:
    st = c("begin_fight", c("new_run", 3))["state"]
    info = c("fight_status", st)
    assert info["turn_limit"] == BATTLE["turn_limit"] and info["turns_left"] == BATTLE["turn_limit"]
    assert not info["can_begin_fight"] and not info["can_equip"] and not info["salvageable"]
    assert "result_reason" not in info


def test_status_reports_core_and_part_health(c) -> None:
    st = c("begin_fight", c("new_run", 3))["state"]
    s = c("status", st, "player")
    assert s["core"] == s["core_max"] == 100 and s["exposed"] is False
    assert set(s["parts"]) == set(SLOTS)
    assert s["parts"]["chest"] == {"id": "chest_basic", "name": "Ribcage Plating", "health": 45,
                                   "max_health": 45, "destroyed": False}
    st["player"]["parts"]["head"].update(health=0, is_destroyed=True)
    assert c("status", st, "player")["parts"]["head"]["destroyed"] is True
    assert c("status", st, "nobody") == {"error": "no such side"}


# ---- refusals ---------------------------------------------------------------------------------


def _reasons_in_source() -> set:
    src = (GAME_DIR / "logic.lua").read_text(encoding="utf-8")
    found = set(re.findall(r'refuse\(state, [^,]+, "([^"]+)"\)', src))
    found |= set(re.findall(r'false, "([^"]+)"', src))
    found |= set(re.findall(r'\breason = "([^"]+)"', src))
    found |= set(re.findall(r'or "(invalid target)"', src))
    return found


def _first_reason(res):
    if isinstance(res, list):
        return next((r["reason"] for r in res if r.get("reason")), None)
    return res["events"][0]["reason"]


def test_every_refusal_reason_is_reachable_and_leaves_state_alone(c) -> None:
    seen = set()

    def refused(res, state, reason):
        assert res["state"] == state, reason
        assert res["events"] == [e for e in res["events"] if e["type"] == "invalid"] and len(res["events"]) == 1
        assert res["events"][0]["reason"] == reason
        seen.add(reason)

    fight = _fight(c, 5)
    idle = c("new_run", 5)
    refused(c("take_turn", idle, "rake", "chest"), idle, "no fight in progress")
    refused(c("take_turn", fight, "nope", "chest"), fight, "unknown action")
    broken = _fight(c, 5)
    broken["player"]["parts"]["left_arm"].update(health=0, is_destroyed=True)
    refused(c("take_turn", broken, "rake", "chest"), broken, "part destroyed")
    spent = _fight(c, 5)
    spent["player"]["parts"]["left_arm"]["uses"]["rake"] = 0
    refused(c("take_turn", spent, "rake", "chest"), spent, "no uses left")
    held = _fight(c, 5)
    held["player"]["status"]["held"] = {"left_arm": held["turn_no"] + 1}
    refused(c("take_turn", held, "rake", "chest"), held, "limb held")
    refused(c("take_turn", fight, "shore_up", None), fight, "nothing to repair")
    refused(c("take_turn", fight, "patch", "left_arm"), fight, "nothing to repair")
    poor = _fight(c, 5)
    poor["player"]["core"] = 6
    refused(c("take_turn", poor, "overclock", "chest"), poor, "core too low")
    boot = _fight(c, 5)
    boot["player"]["skills"] = {"equipped": ["reboot"], "uses": {"reboot": 1}}
    refused(c("take_turn", boot, "reboot", None), boot, "core at full health")
    refused(c("take_turn", fight, "rake", "nope"), fight, "invalid target")
    refused(c("take_turn", fight, "rake", "core"), fight, "core not exposed")
    gone = _fight(c, 5)
    gone["foe"]["parts"]["head"].update(health=0, is_destroyed=True)
    refused(c("take_turn", gone, "rake", "head"), gone, "part destroyed")
    hurt = _fight(c, 5)
    hurt["player"]["parts"]["left_arm"]["health"] = 5
    refused(c("take_turn", hurt, "patch", "head"), hurt, "not damaged")
    refused(c("begin_fight", fight), fight, "fight in progress")
    lost = dict(fight, phase="lost")
    refused(c("begin_fight", lost), lost, "run is over")
    won = _won_state(c)
    refused(c("story_fight", idle, "nobody"), idle, "unknown story foe")
    refused(c("story_take_part", fight, "arm_pile"), fight, "no win to take from")
    refused(c("story_take_part", won, "nope"), won, "unknown part")
    refused(c("salvage", fight, "left_arm"), fight, "no win to salvage from")
    refused(c("salvage", won, "head"), won, "part destroyed")
    refused(c("salvage", won, "nope"), won, "invalid slot")
    taken = c("salvage", won, "left_arm")["state"]
    refused(c("salvage", taken, "left_arm"), taken, "already salvaged")
    refused(c("equip", fight, "arm_basic"), fight, "not between fights")
    refused(c("equip", won, "arm_basic"), won, "not in bag")
    refused(c("equip", taken, c("fight_status", taken)["bag"][0], "head"), taken, "wrong slot")
    refused(c("set_skills", fight, ["patch"]), fight, "not between fights")
    refused(c("set_skills", won, ["patch", "overclock", "patch"]), won, "too many skills")
    refused(c("set_skills", won, ["nope"]), won, "unknown skill")
    refused(c("set_skills", won, ["focus"]), won, "skill locked")
    refused(c("set_skills", won, ["patch", "patch"]), won, "duplicate skill")
    hard = c("new_run", 5, {"difficulty": "hard"})
    hard["bag"] = {"items": [_part("chest_heavy")]}
    refused(c("equip", hard, "chest_heavy"), hard, "over budget")
    starter_ids = ["head_basic", "chest_basic", "arm_basic", "arm_pile", "leg_basic", "leg_sprint"]
    assert c("check_build", starter_ids, "nightmare")["reason"] == "unknown difficulty"
    seen.add("unknown difficulty")
    assert _first_reason(c("list_targets", fight, "nope")) == "unknown action"
    seen.add("unknown action")
    assert c("list_moves", idle, "player")[0]["reason"] == "no fight in progress"
    assert _reasons_in_source() <= seen, _reasons_in_source() - seen


def test_take_turn_does_not_mutate_and_is_deterministic(session, c) -> None:
    st = c("begin_fight", c("new_run", 11))["state"]
    snapshot = yaml.safe_dump(st)
    r1 = c("take_turn", st, "rake", "chest")
    assert yaml.safe_dump(st) == snapshot
    assert c("take_turn", st, "rake", "chest") == r1
    assert r1["state"]["turn_no"] == 1
    assert r1["events"][0] == {"type": "turn_start", "turn": 1}
    assert r1["events"][1]["type"] == "move"
    _, mutated = _call_watching_mutation(session, "take_turn", st, "rake", "chest")
    assert not mutated


def test_events_follow_the_animation_contract(c) -> None:
    seen_types, clips = set(), set()
    for seed in range(40):
        _, log, _ = _play(c, seed)
        for events in log:
            for e in events:
                seen_types.add(e["type"])
                if e["type"] == "move":
                    assert set(e) >= {"side", "id", "source_slot", "target", "kind", "clip"}
                    clips.add(e["clip"])
                    assert e["clip"] == {"strike": "attack_melee", "shot": "attack_ranged", "guard": "guard",
                                         "utility": "skill"}[e["kind"]]
                if e["type"] == "fight_over":
                    assert e["result"] in ("won", "lost") and e["reason"] in ("core_destroyed", "turn_limit")
    assert {"turn_start", "move", "miss", "part_damage", "core_damage", "part_destroyed", "fight_over"} <= seen_types
    assert "attack_melee" in clips


def test_guard_moves_use_the_guard_clip(c) -> None:
    st = _fight(c, 5, player={"head": "head_iron"})
    res = c("take_turn", st, "brace", None)
    move = next(e for e in res["events"] if e["type"] == "move" and e["side"] == "player")
    assert move["clip"] == "guard" and move["kind"] == "guard" and move["target"] == "self"
    assert next(e for e in res["events"] if e["type"] == "status_applied" and e["side"] == "player")["status"] == "brace"
    assert [m["side"] for m in res["events"] if m["type"] == "move"][0] == "player"


# ---- turn limit ---------------------------------------------------------------------------------


def _limit_state(c, player_core, foe_core):
    st = _fight(c, 5)
    st["turn_no"] = st["turn_limit"] - 1
    st["player"]["core"] = player_core
    st["foe"]["core"] = foe_core
    return st


def test_turn_limit_goes_to_the_healthier_core(c) -> None:
    st = _limit_state(c, 100, 30)
    res = c("take_turn", st, "ram", "head")
    assert res["state"]["phase"] == "won" and res["state"]["result_reason"] == "turn_limit"
    over = res["events"][-1]
    assert over["type"] == "fight_over" and over["reason"] == "turn_limit" and over["result"] == "won"
    st = _limit_state(c, 30, st["foe"]["core_max"])
    res = c("take_turn", st, "ram", "head")
    assert res["state"]["phase"] == "lost" and res["events"][-1]["reason"] == "turn_limit"
    assert c("fight_status", res["state"])["result_reason"] == "turn_limit"


def test_turn_limit_does_not_end_the_fight_early(c) -> None:
    st = _limit_state(c, 100, 100)
    st["turn_no"] -= 1
    assert c("take_turn", st, "ram", "head")["state"]["phase"] == "fight"


def test_turn_limit_is_exposed_in_state_and_status(c) -> None:
    st = c("begin_fight", c("new_run", 2))["state"]
    assert st["turn_limit"] == 60
    res = c("take_turn", st, "rake", "chest")
    assert c("fight_status", res["state"])["turns_left"] == 59


# ---- full fights ----------------------------------------------------------------------------------


def test_deterministic_replay_in_a_fresh_vm(c) -> None:
    other = load_game("chimera_scrapyard", seed=999).executor.call
    for seed in (3, 21, 77):
        a = _play(c, seed)
        b = _play(other, seed)
        assert a[0] == b[0] and a[1] == b[1]


def test_full_fight_salvage_equip_next_fight(c) -> None:
    seed = next(s for s in range(300) if _play(c, s)[0]["phase"] == "won")
    won, log, _ = _play(c, seed)
    assert (won, log) == _play(c, seed)[:2]
    assert won["phase"] == "won" and log[-1][-1]["type"] == "fight_over"
    slots = c("fight_status", won)["salvageable"]
    assert slots
    slot = slots[0]
    foe_part = won["foe"]["parts"][slot]
    after = c("salvage", won, slot)["state"]
    assert [i["id"] for i in after["bag"]["items"]] == [foe_part["id"]]
    old_id = after["player"]["parts"][foe_part["slot"]]["id"]
    equipped = c("equip", after, foe_part["id"])["state"]
    assert equipped["player"]["parts"][foe_part["slot"]]["id"] == foe_part["id"]
    assert [i["id"] for i in equipped["bag"]["items"]] == [old_id]
    nxt = c("begin_fight", equipped)["state"]
    assert nxt["fight_no"] == 2 and nxt["phase"] == "fight"
    assert c("status", nxt, "player")["core"] == c("status", nxt, "player")["core_max"]
    assert all(p["health"] == p["max_health"] for p in nxt["player"]["parts"].values())


def test_chest_swap_changes_core_health(c) -> None:
    st = _won_state(c)
    st["bag"] = {"items": [_part("chest_heavy")]}
    st = c("equip", st, "chest_heavy")["state"]
    nxt = c("begin_fight", st)["state"]
    assert c("status", nxt, "player")["core_max"] == BATTLE["core_base"] + PART_DATA["chest_heavy"]["endurance"]


def test_balance_greedy_win_rate_move_use_and_turn_limit(c) -> None:
    wins, used, longest = 0, Counter(), 0
    reasons = Counter()
    for seed in range(1000):
        state, _, u = _play(c, seed)
        assert state["phase"] in ("won", "lost")
        assert state["turn_no"] <= state["turn_limit"]
        longest = max(longest, state["turn_no"])
        wins += state["phase"] == "won"
        used.update(u)
        reasons[state["result_reason"]] += 1
    total = sum(used.values())
    top_id, top_n = used.most_common(1)[0]
    print(f"greedy win rate over 1000 fights: {wins / 10:.1f}%; longest fight {longest} turns; ends {dict(reasons)}")
    print("move use:", [(k, round(100 * v / total, 1)) for k, v in used.most_common()])
    assert 400 <= wins <= 700
    assert top_n / total <= 0.70, (top_id, top_n / total)


def test_balance_on_a_second_seed_range(c) -> None:
    wins = sum(_play(c, seed)[0]["phase"] == "won" for seed in range(5000, 5300))
    print(f"greedy win rate over seeds 5000-5299: {wins / 3:.1f}%")
    assert 0.40 * 300 <= wins <= 0.70 * 300
