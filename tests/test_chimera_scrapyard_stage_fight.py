"""test_chimera_scrapyard_stage_fight.py — the stage fight's pure rules.

The rules live in games/chimera_scrapyard/stage_fight.lua with every number in
stage_fight.yaml (design: docs/design/Scrapyard_Short_Story_MVP_Design.md §6).
Part definitions come from data.yaml, as the wiring step will pass them.
"""

from pathlib import Path

import pytest
import yaml
from lupa.lua54 import LuaRuntime

pytestmark = pytest.mark.chimera_scrapyard

REPO = Path(__file__).resolve().parents[1]
GAME = REPO / "games" / "chimera_scrapyard"
DATA = yaml.safe_load((GAME / "data.yaml").read_text(encoding="utf-8"))
STAGE = yaml.safe_load((GAME / "stage_fight.yaml").read_text(encoding="utf-8"))

# the player starts with no right arm; arm_pile joins against the later foes
PARTS_ONE_ARM = ["head_basic", "chest_basic", "arm_basic", "leg_basic", "leg_sprint"]
PARTS_TWO_ARMS = PARTS_ONE_ARM + ["arm_pile"]
SLOTS = ("head", "chest", "left_arm", "right_arm", "left_leg", "right_leg")
CARD_ORDER = ("headbutt", "piston_slam", "rake", "bump", "kick", "dash", "block", "shore_up")


@pytest.fixture(scope="module")
def lua():
    rt = LuaRuntime(unpack_returned_tuples=True)
    rt.execute((GAME / "stage_fight.lua").read_text(encoding="utf-8"))
    return rt


@pytest.fixture(scope="module")
def ser(lua):
    return lua.eval(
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


@pytest.fixture(scope="module")
def deepcopy(lua):
    return lua.eval(
        """
        (function()
          local function cp(t)
            if type(t) ~= "table" then return t end
            local c = {}
            for k, v in pairs(t) do c[k] = cp(v) end
            return c
          end
          return cp
        end)()
        """
    )


def _new_fight(lua, foe="clank", parts=PARTS_ONE_ARM, seed=1):
    g = lua.globals()
    res = g.new_fight(
        lua.table_from(STAGE, recursive=True),
        lua.table_from(DATA["parts"], recursive=True),
        lua.table_from(parts), foe, seed)
    return res["state"]


def _events(res):
    return [dict(e.items()) for e in res["events"].values()]


def _types(res):
    return [e["type"] for e in _events(res)]


def _blows(res, side=None):
    return [e for e in _events(res)
            if e["type"] == "blow" and (side is None or e["side"] == side)]


def _cards(lua, state):
    return {r["id"]: r for r in lua.globals().cards(state).values()}


def _break(state, side, slot):
    state[side]["parts"][slot]["health"] = 0
    state[side]["parts"][slot]["broken"] = True


def _strategy(lua, state):
    """The plain strategy: the strongest usable card at a height the foe does not guard."""
    g = lua.globals()
    guard = g.foe_stance(state)
    best = None
    for row in g.cards(state).values():
        if not row["usable"] or (row["power"] or 0) <= 0 or row["height"] == guard:
            continue
        if best is None or row["power"] > best["power"]:
            best = row
    return best["id"] if best is not None else "bump"


# ---- the cards -----------------------------------------------------------------


def test_the_eight_cards_come_in_display_order(lua):
    state = _new_fight(lua)
    rows = list(lua.globals().cards(state).values())
    assert [r["id"] for r in rows] == list(CARD_ORDER)
    assert [r["column"] for r in rows] == ["high", "high", "mid", "mid", "low", "low",
                                         "defend", "defend"]
    assert [r["height"] for r in rows] == ["high", "high", "mid", "mid", "low", "low",
                                           "defend", "defend"]


def test_a_missing_part_leaves_its_card_blank(lua):
    cards = _cards(lua, _new_fight(lua, foe="clank"))
    assert cards["piston_slam"]["usable"] is False
    assert cards["piston_slam"]["reason"] == "part missing"
    # the same card works once the arm is there
    cards = _cards(lua, _new_fight(lua, foe="zip", parts=PARTS_TWO_ARMS))
    assert cards["piston_slam"]["usable"] is True


def test_a_broken_part_leaves_its_card_blank(lua):
    state = _new_fight(lua, foe="zip", parts=PARTS_TWO_ARMS)
    _break(state, "player", "right_arm")
    _break(state, "player", "left_arm")
    cards = _cards(lua, state)
    assert cards["piston_slam"]["usable"] is False
    assert cards["piston_slam"]["reason"] == "part broken"
    assert cards["rake"]["usable"] is False
    assert cards["rake"]["reason"] == "part broken"


def test_bump_is_always_usable(lua):
    state = _new_fight(lua)
    for slot in SLOTS:
        part = state["player"]["parts"][slot]
        if part is not None:
            part["health"] = 0
            part["broken"] = True
    cards = _cards(lua, state)
    assert cards["bump"]["usable"] is True
    res = lua.globals().take_card(state, "bump")
    assert "invalid" not in _types(res)


# ---- routing -------------------------------------------------------------------


def test_high_strikes_the_head_then_the_arms(lua):
    g = lua.globals()
    # zip guards mid on turn 1 and low on turn 3: high blows are unguarded there
    state = _new_fight(lua, foe="zip", parts=PARTS_TWO_ARMS)
    res = g.take_card(state, "headbutt")
    assert _blows(res, "player")[0]["slot"] == "head"

    _break(res["state"], "foe", "head")
    res = g.take_card(res["state"], "bump")  # turn 2, guard high: let it pass
    res = g.take_card(res["state"], "headbutt")  # turn 3, guard low
    blow = _blows(res, "player")[0]
    assert blow["slot"] == "left_arm"
    assert "guarded" not in _types(res)

    _break(res["state"], "foe", "left_arm")
    res = g.take_card(res["state"], "bump")  # turn 4, guard high: let it pass
    res = g.take_card(res["state"], "headbutt")  # turn 5, guard mid again
    blow = _blows(res, "player")[0]
    assert blow["slot"] == "right_arm"
    assert "guarded" not in _types(res)


def test_mid_strikes_the_chest(lua):
    res = lua.globals().take_card(_new_fight(lua), "rake")
    assert _blows(res, "player")[0]["slot"] == "chest"


def test_low_strikes_the_legs(lua):
    g = lua.globals()
    state = _new_fight(lua)
    res = g.take_card(state, "kick")  # clank turn 1 guards high: low is open
    assert _blows(res, "player")[0]["slot"] == "left_leg"

    _break(res["state"], "foe", "left_leg")
    res = g.take_card(res["state"], "bump")  # turn 2 guards low: let it pass
    res = g.take_card(res["state"], "kick")  # turn 3 guards mid: low is open
    blow = _blows(res, "player")[0]
    assert blow["slot"] == "right_leg"
    assert "guarded" not in _types(res)


def test_an_empty_height_routes_to_mid(lua):
    g = lua.globals()
    state = _new_fight(lua)
    for slot in ("head", "left_arm", "right_arm"):
        _break(state, "foe", slot)
    res = g.take_card(state, "bump")  # turn 1 guards high: let it pass
    res = g.take_card(res["state"], "headbutt")  # turn 2 guards low: high is open
    blow = _blows(res, "player")[0]
    assert blow["slot"] == "chest"
    assert blow["amount"] == 20
    assert "guarded" not in _types(res)

    state = _new_fight(lua)
    for slot in ("left_leg", "right_leg"):
        _break(state, "foe", slot)
    res = g.take_card(state, "kick")  # turn 1 guards high: low is open
    blow = _blows(res, "player")[0]
    assert blow["slot"] == "chest"
    assert blow["amount"] == 22
    assert "guarded" not in _types(res)


# ---- the foe's stance -------------------------------------------------------------


def test_the_foe_shows_the_height_it_guards(lua):
    g = lua.globals()
    state = _new_fight(lua)
    pattern = STAGE["foes"]["clank"]["pattern"]
    for turn, row in enumerate(pattern):
        assert g.foe_stance(state) == row["guard"], turn
        res = g.take_card(state, "bump")
        state = res["state"]
    # the pattern repeats
    assert g.foe_stance(state) == pattern[0]["guard"]


def test_a_guarded_blow_lands_on_an_arm_for_less(lua):
    g = lua.globals()
    state = _new_fight(lua)  # clank guards high on turn 1
    res = g.take_card(state, "headbutt")
    blow = _blows(res, "player")[0]
    assert blow["slot"] == "left_arm"
    assert blow["amount"] == 20 * 50 // 100
    assert "guarded" in _types(res)


def test_a_guarded_blow_with_no_arm_lands_on_the_routed_slot(lua):
    g = lua.globals()
    state = _new_fight(lua)
    for slot in ("left_arm", "right_arm"):
        _break(state, "foe", slot)
    res = g.take_card(state, "headbutt")  # still turn 1, guard is high
    blow = _blows(res, "player")[0]
    assert blow["slot"] == "head"
    assert blow["amount"] == 20 * 50 // 100


def test_an_unguarded_blow_is_full_strength(lua):
    res = lua.globals().take_card(_new_fight(lua), "rake")  # turn 1 guard is high
    blow = _blows(res, "player")[0]
    assert blow["amount"] == 34
    assert "guarded" not in _types(res)


# ---- block ---------------------------------------------------------------------


def test_block_halves_one_blow_only(lua):
    g = lua.globals()
    state = _new_fight(lua)  # clank turn 1: piston_slam 55 high
    res = g.take_card(state, "block")
    blow = _blows(res, "foe")[0]
    assert blow["amount"] == 55 * 50 // 100
    assert "blocked" in _types(res)
    # the next blow lands at full strength: clank turn 2 is pinch 36 mid
    res = g.take_card(res["state"], "bump")
    blow = _blows(res, "foe")[0]
    assert blow["amount"] == 36
    assert "blocked" not in _types(res)


def test_block_resolves_before_a_faster_blow(lua):
    g = lua.globals()
    state = _new_fight(lua, foe="zip", parts=PARTS_TWO_ARMS)
    res = g.take_card(state, "bump")  # turn 1 passes: talon_flick mid
    # zip turn 2 is winged_heel 26 low at priority 1; block must still halve it
    res = g.take_card(res["state"], "block")
    card_events = [e["id"] for e in _events(res) if e["type"] == "card"]
    assert card_events == ["block", "winged_heel"]
    blow = _blows(res, "foe")[0]
    assert blow["amount"] == 26 * 50 // 100
    assert "blocked" in _types(res)


# ---- the core -------------------------------------------------------------------


def test_the_core_opens_only_when_the_chest_breaks(lua):
    g = lua.globals()
    # foe blows that leave the chest standing never reach the core
    state = _new_fight(lua)
    res = g.take_card(state, "bump")  # foe piston_slam 55 high hits the head, no core
    assert "core_damage" not in _types(res)
    assert res["state"]["player"]["core"] == res["state"]["player"]["core_max"]
    # a mid blow on a chest already broken hits the core
    _break(res["state"], "player", "chest")
    res = g.take_card(res["state"], "bump")  # foe turn 2: pinch 36 mid
    foe_blow = _blows(res, "foe")[0]
    assert foe_blow["slot"] == "core"
    assert foe_blow["amount"] == 36
    assert "core_damage" in _types(res)


def test_mid_blows_strike_the_core_once_it_is_open(lua):
    g = lua.globals()
    state = _new_fight(lua)
    _break(state, "foe", "chest")
    res = g.take_card(state, "rake")
    blow = _blows(res, "player")[0]
    assert blow["slot"] == "core"
    assert blow["amount"] == 34
    assert res["state"]["foe"]["core"] == res["state"]["foe"]["core_max"] - 34


def test_breaking_the_chest_opens_the_core(lua):
    g = lua.globals()
    state = _new_fight(lua)
    state["foe"]["parts"]["chest"]["health"] = 10  # one rake breaks it
    res = g.take_card(state, "rake")
    types = _types(res)
    assert "part_broken" in types
    assert "core_opened" in types
    assert res["state"]["foe"]["core_open"] is True


def test_an_empty_core_ends_the_fight(lua):
    g = lua.globals()
    state = _new_fight(lua)
    state["foe"]["core"] = 10
    _break(state, "foe", "chest")
    res = g.take_card(state, "rake")
    over = [e for e in _events(res) if e["type"] == "fight_over"]
    assert len(over) == 1 and over[0]["result"] == "won"
    # and a lost fight ends the same way, on the player's core
    state = _new_fight(lua)
    state["player"]["core"] = 10
    _break(state, "player", "chest")
    res = g.take_card(state, "bump")  # foe piston_slam is high; turn 2 pinch is mid
    res = g.take_card(res["state"], "bump")
    over = [e for e in _events(res) if e["type"] == "fight_over"]
    assert over and over[0]["result"] == "lost"


# ---- the foe ---------------------------------------------------------------------


def test_a_foe_whose_card_needs_a_broken_part_uses_bump(lua):
    g = lua.globals()
    state = _new_fight(lua)  # clank turn 1 card is piston_slam, needs arm_pile
    _break(state, "foe", "right_arm")
    res = g.take_card(state, "bump")
    foe_card = [e for e in _events(res) if e["type"] == "card" and e["side"] == "foe"]
    assert foe_card[0]["id"] == "bump"


# ---- a part broken earlier in the same turn ----------------------------------------


def test_a_foe_card_whose_part_broke_this_turn_uses_bump(lua):
    g = lua.globals()
    # clank turn 1: guard high, card piston_slam (right arm). The guarded headbutt
    # lands on the right arm once the left one is gone and breaks it this turn.
    state = _new_fight(lua)
    _break(state, "foe", "left_arm")
    state["foe"]["parts"]["right_arm"]["health"] = 10
    res = g.take_card(state, "headbutt")
    blow = _blows(res, "player")[0]
    assert blow["slot"] == "right_arm" and blow["amount"] == 10
    assert any(e["type"] == "part_broken" and e["side"] == "foe"
               and e["slot"] == "right_arm" for e in _events(res))
    foe_card = [e for e in _events(res) if e["type"] == "card" and e["side"] == "foe"]
    assert foe_card[0]["id"] == "bump"
    assert _blows(res, "foe")[0]["amount"] == 10
    assert res["state"]["foe"]["uses"]["piston_slam"] == 3


def test_a_player_card_whose_part_broke_this_turn_is_lost(lua):
    g = lua.globals()
    state = _new_fight(lua, foe="zip", parts=PARTS_TWO_ARMS)
    res = g.take_card(state, "bump")  # turn 1 passes: talon_flick mid
    state = res["state"]
    state["player"]["parts"]["left_leg"]["health"] = 20
    # zip turn 2: winged_heel (priority 1) strikes first and breaks the kick's leg
    res = g.take_card(state, "kick")
    (lost,) = [e for e in _events(res) if e["type"] == "action_lost"]
    assert lost["side"] == "player"
    assert lost["card"] == "kick"
    assert lost["reason"] == "part broken"
    assert res["state"]["player"]["uses"]["kick"] == 12
    assert _blows(res, "player") == []


def test_shore_up_is_lost_when_the_chest_broke_first(lua):
    g = lua.globals()
    state = _new_fight(lua, foe="zip", parts=PARTS_TWO_ARMS)
    _break(state, "player", "left_leg")
    _break(state, "player", "right_leg")
    res = g.take_card(state, "bump")  # turn 1: talon_flick 42 mid leaves the chest at 3
    state = res["state"]
    assert state["player"]["parts"]["chest"]["health"] == 3
    # turn 2: winged_heel (priority 1) strikes first; with the legs gone it routes
    # to the chest and breaks it before shore_up can resolve
    res = g.take_card(state, "shore_up")
    (lost,) = [e for e in _events(res) if e["type"] == "action_lost"]
    assert lost["side"] == "player"
    assert lost["card"] == "shore_up"
    assert lost["reason"] == "part broken"
    assert res["state"]["player"]["uses"]["shore_up"] == 2
    assert "repair" not in _types(res)


def test_shore_up_chosen_while_full_repairs_after_a_faster_blow(lua):
    g = lua.globals()
    state = _new_fight(lua, foe="zip", parts=PARTS_TWO_ARMS)
    _break(state, "player", "left_leg")
    _break(state, "player", "right_leg")
    state["turn"] = 1
    chest = state["player"]["parts"]["chest"]
    assert chest["health"] == chest["max_health"]
    assert _cards(lua, state)["shore_up"]["usable"] is True

    res = g.take_card(state, "shore_up")

    assert "invalid" not in _types(res)
    card_events = [e["id"] for e in _events(res) if e["type"] == "card"]
    assert card_events == ["winged_heel", "shore_up"]
    blow = _blows(res, "foe")[0]
    assert blow["slot"] == "chest"
    assert blow["amount"] == 26
    (repair,) = [e for e in _events(res) if e["type"] == "repair"]
    assert repair["side"] == "player"
    assert repair["slot"] == "chest"
    assert repair["amount"] == 12
    assert res["state"]["player"]["uses"]["shore_up"] == 1
    assert res["state"]["player"]["parts"]["chest"]["health"] == 45 - 26 + 12


def test_shore_up_is_lost_when_the_chest_is_still_full(lua):
    g = lua.globals()
    state = _new_fight(lua, foe="zip", parts=PARTS_TWO_ARMS)
    state["turn"] = 1
    chest = state["player"]["parts"]["chest"]
    assert chest["health"] == chest["max_health"]
    assert _cards(lua, state)["shore_up"]["usable"] is True

    res = g.take_card(state, "shore_up")

    (lost,) = [e for e in _events(res) if e["type"] == "action_lost"]
    assert lost["side"] == "player"
    assert lost["card"] == "shore_up"
    assert lost["reason"] == "nothing to repair"
    assert res["state"]["player"]["uses"]["shore_up"] == 2
    assert res["state"]["player"]["parts"]["chest"]["health"] == 45
    assert "repair" not in _types(res)
    assert not any(e["type"] == "card" and e["side"] == "player" and e["id"] == "shore_up"
                   for e in _events(res))


# ---- refusals --------------------------------------------------------------------


def test_an_unknown_card_is_refused(lua, ser):
    g = lua.globals()
    state = _new_fight(lua)
    res = g.take_card(state, "no_such_card")
    (ev,) = _events(res)
    assert ev["type"] == "invalid"
    assert ser(res["state"]) == ser(state)


def test_a_blank_card_is_refused(lua, ser):
    g = lua.globals()
    state = _new_fight(lua)  # no right arm: piston_slam is blank
    res = g.take_card(state, "piston_slam")
    (ev,) = _events(res)
    assert ev["type"] == "invalid"
    assert ev["reason"] == "part missing"
    assert ser(res["state"]) == ser(state)


def test_a_card_after_the_fight_is_refused(lua, ser):
    g = lua.globals()
    state = _new_fight(lua)
    state["foe"]["core"] = 1
    _break(state, "foe", "chest")
    state = g.take_card(state, "rake")["state"]
    res = g.take_card(state, "rake")
    (ev,) = _events(res)
    assert ev["type"] == "invalid"
    assert ev["reason"] == "no fight in progress"
    assert ser(res["state"]) == ser(state)


# ---- saving and determinism --------------------------------------------------------


def test_a_fight_saved_mid_fight_continues_identically(lua, ser, deepcopy):
    g = lua.globals()
    state = _new_fight(lua)
    state = g.take_card(state, "rake")["state"]
    saved = deepcopy(state)
    # the same card from the live state and the restored copy gives the same fight
    first = g.take_card(state, "kick")
    second = g.take_card(saved, "kick")
    assert ser(second["state"]) == ser(first["state"])
    assert [ser(e) for e in second["events"].values()] == \
           [ser(e) for e in first["events"].values()]


def test_the_same_choices_give_the_same_events(lua, ser):
    g = lua.globals()
    log = []
    for _ in range(2):
        state = _new_fight(lua, foe="zip", parts=PARTS_TWO_ARMS, seed=7)
        turns = []
        while state["phase"] == "fight":
            res = g.take_card(state, _strategy(lua, state))
            turns.append([ser(e) for e in res["events"].values()])
            state = res["state"]
        log.append(turns)
    assert log[0] == log[1]


# ---- the three story fights --------------------------------------------------------


@pytest.mark.parametrize("foe,parts", [
    ("clank", PARTS_ONE_ARM),
    ("zip", PARTS_TWO_ARMS),
    ("queen", PARTS_TWO_ARMS),
])
def test_the_plain_strategy_wins_in_four_to_eight_turns(lua, foe, parts):
    g = lua.globals()
    state = _new_fight(lua, foe=foe, parts=parts)
    turns = 0
    while state["phase"] == "fight" and turns < 20:
        res = g.take_card(state, _strategy(lua, state))
        state = res["state"]
        turns += 1
    assert state["phase"] == "won"
    assert 4 <= turns <= 8
