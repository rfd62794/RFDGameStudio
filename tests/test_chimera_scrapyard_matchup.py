"""test_chimera_scrapyard_matchup.py — the pure rules rows behind the comparison card."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

import lupa
import lupa.lua54
import pytest

from studio.executor import Executor
from studio.loader import load_game_files

pytestmark = pytest.mark.chimera_scrapyard


def _runtime(module):
    files = load_game_files("chimera_scrapyard")
    src = files.engine_source + "\n\n" + files.logic
    ex = Executor.__new__(Executor)
    ex._lua = module.LuaRuntime(unpack_returned_tuples=True)
    ex._lua.execute(src)
    return ex


@pytest.fixture(scope="module", params=[lupa, lupa.lua54], ids=["default", "lua54"])
def runtime(request):
    return _runtime(request.param)


@pytest.fixture(scope="module")
def c(runtime):
    return runtime.call


def _starter_fight(c):
    return c("begin_fight", c("new_run", 219))["state"]


def _serialiser(runtime):
    return runtime._lua.eval(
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


def _call_watching_mutation(runtime, fn, *args):
    ser = _serialiser(runtime)
    lua_args = [runtime._to_lua(a) for a in args]
    before = [ser(a) for a in lua_args]
    result = runtime._lua.globals()[fn](*lua_args)
    after = [ser(a) for a in lua_args]
    return result, before != after


def test_starter_fight_card_values(c) -> None:
    card = c("fight_card", _starter_fight(c))
    for side, core_max in (("player", 100), ("foe", 125)):
        row = card[side]
        assert row["core"] == row["core_max"] == core_max
        assert row["body"] == row["body_max"] == 235
        assert row["hardest"] == {"id": "piston_slam", "name": "Piston Slam", "power": 55}
        assert "variant" not in row
    assert card["player"]["speed"] == 85
    assert card["player"]["aim"] == 35
    assert card["foe"]["speed"] == 90
    assert card["foe"]["aim"] == 30


def test_zone_foe_hardest_hit_is_boosted(c) -> None:
    state = c("enter_zone", c("new_run", 219), "rust_yard")["state"]
    row = c("fight_card", state)["foe"]
    assert row["hardest"]["id"] == "piston_slam"
    assert row["hardest"]["power"] == 24
    assert row["variant"] in {"Rusted", "Standard", "Plated", "Overclocked"}
    head = state["foe"]["parts"]["head"]
    assert row["aim"] == head["accuracy"] + state["foe"].get("accuracy_bonus", 0)


def test_hardest_power_matches_a_core_hit(c) -> None:
    state = _starter_fight(c)
    state["foe"]["parts"]["chest"].update(health=0, is_destroyed=True)
    state["foe"]["exposed"] = True
    state["foe"]["status"]["brace"] = 0
    hardest = c("fight_card", state)["player"]["hardest"]
    core = next(r for r in c("list_targets", state, hardest["id"]) if r["target"] == "core")
    assert core["allowed"] is True
    assert core["core_damage"] == hardest["power"]


def test_destroyed_legs_and_head_lower_speed_and_aim(c) -> None:
    state = _starter_fight(c)
    before = c("fight_card", state)["player"]
    state["player"]["parts"]["left_leg"].update(health=0, is_destroyed=True)
    state["player"]["parts"]["head"].update(health=0, is_destroyed=True)
    row = c("fight_card", state)["player"]
    assert before["speed"] == 85
    assert row["speed"] == 55
    assert before["aim"] == 35
    assert row["aim"] == 0


def test_fight_card_does_not_change_the_state(runtime, c) -> None:
    state = _starter_fight(c)
    _, mutated = _call_watching_mutation(runtime, "fight_card", state)
    assert not mutated
    assert c("fight_card", state) == c("fight_card", state)


def test_fight_card_without_a_foe_is_an_error(c) -> None:
    assert c("fight_card", c("new_run", 219)) == {"error": "no fight in progress"}
