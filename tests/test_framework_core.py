"""Framework modules in engine/framework/: each tested on Lua 5.3, 5.4 and fengari."""

import json

import pytest

from tests._framework_helpers import BACKEND_PARAMS, lua_json
from studio.framework_runtime import framework_sources, run_lua

pytestmark = pytest.mark.shared


@pytest.fixture(params=BACKEND_PARAMS)
def backend(request):
    return request.param


# ---- rng: pinned values, identical on every runtime ----

# RNG Option 2: Framework.rng is mulberry32, so these equal TypeScript mulberry32(42)
# (full TS golden-vector parity lives in tests/test_rng_parity.py).
SEED_42 = [0.6011037519201636, 0.44829055899754167, 0.8524657934904099, 0.6697340414393693, 0.17481389874592423]


def test_rng_pinned_floats(backend):
    got = lua_json(backend, "local r = Framework.rng.new(42) local t = {} for i = 1, 5 do t[i] = Framework.rng.next(r) end return t")
    assert got == pytest.approx(SEED_42, abs=1e-12)


def test_rng_pinned_state_after_1000_draws(backend):
    got = lua_json(backend, "local r = Framework.rng.new(2147483647) for i = 1, 1000 do Framework.rng.next(r) end return r")
    assert got == {"s": 4057228551}


def test_rng_int_pick_shuffle_pinned(backend):
    got = lua_json(
        backend,
        "local r = Framework.rng.new(9) local t = {} for i = 1, 6 do t[i] = Framework.rng.int(r, 1, 6) end "
        "local l = Framework.rng.shuffle(r, {1,2,3,4,5}) return {rolls = t, shuffled = l, pick = Framework.rng.pick(r, {'a','b','c'})}",
    )
    assert got == {"rolls": [2, 6, 1, 5, 5, 5], "shuffled": [3, 5, 1, 4, 2], "pick": "c"}


def test_rng_same_seed_same_stream_and_state_is_plain_data(backend):
    got = lua_json(
        backend,
        "local a, b = Framework.rng.new(5), Framework.rng.new(5) Framework.rng.next(a) Framework.rng.next(b) "
        "local copy = Framework.json.clone(a) return {Framework.rng.next(a) == Framework.rng.next(copy), Framework.rng.next(a) == Framework.rng.next(b)}",
    )
    assert got == [True, False]


# ---- json ----

def test_json_canonical_and_round_trip(backend):
    got = lua_json(
        backend,
        "local t = {z = 1, a = {1, 2.5, 'x\\n\"y'}, m = {}} local s = Framework.json.encode(t) "
        "local back = Framework.json.decode(s) return {s, Framework.json.encode(back)}",
    )
    assert got[0] == '{"a":[1,2.5,"x\\n\\"y"],"m":[],"z":1}'
    assert got[1] == got[0]


def test_json_decode_errors_say_where(backend):
    got = lua_json(backend, "local v, err = Framework.json.decode('{\"a\": }') return {err}")
    assert "position" in got[0]


# ---- events ----

def test_events_validate(backend):
    got = lua_json(
        backend,
        "local E = Framework.events local ok1 = E.validate({type = 'damage', target = 'enemy', amount = 3}) "
        "local ok2, why = E.validate({type = 'damage', target = 'enemy'}) local ok3 = E.validate({type = 'nope'}) return {ok1, ok2, why, ok3}",
    )
    assert got == [True, False, "event 'damage' field 'amount' must be a number", False]


# ---- scene ----

SCENE_DEF = (
    "local def = {start = 'a', scenes = {a = {on = {go = {to = 'b'}, menu = {push = 'm'}}}, "
    "b = {on = {back = {to = 'a'}}}, m = {on = {back = {pop = true}}}}} "
)


def test_scene_reducer_is_pure_and_emits_events(backend):
    got = lua_json(
        backend,
        SCENE_DEF + "local S = Framework.scene local st = S.new(def) local n, ev = S.reduce(def, st, {type = 'go'}) "
        "return {before = st.scene, after = n.scene, types = {ev[1].type, ev[2].type}}",
    )
    assert got == {"before": "a", "after": "b", "types": ["scene_left", "scene_entered"]}


def test_scene_push_pop_and_unknown_intent(backend):
    got = lua_json(
        backend,
        SCENE_DEF + "local S = Framework.scene local st = S.new(def) local p = S.reduce(def, st, {type = 'menu'}) "
        "local back = S.reduce(def, p, {type = 'back'}) local same, ev = S.reduce(def, st, {type = 'zzz'}) "
        "local _, ev2 = S.reduce(def, st, {type = 'back'}) return {p.scene, #p.stack, back.scene, same.scene, ev[1].type, ev2[1].type}",
    )
    assert got == ["m", 1, "a", "a", "ignored", "ignored"]


def test_scene_pop_on_empty_stack_is_rejected(backend):
    got = lua_json(
        backend,
        "local def = {start = 'm', scenes = {m = {on = {back = {pop = true}}}}} local S = Framework.scene "
        "local n, ev = S.reduce(def, S.new(def), {type = 'back'}) return {n.scene, ev[1].type}",
    )
    assert got == ["m", "rejected"]


def test_scene_analyze_finds_problems(backend):
    got = lua_json(
        backend,
        "local def = {start = 'a', scenes = {a = {on = {go = {to = 'b'}, bad = {to = 'nowhere'}}}, b = {on = {}}, "
        "island = {on = {go = {to = 'a'}}}, end_ = {final = true, on = {}}}} "
        "local r = Framework.scene.analyze(def) return {r.unknown, r.unreachable, r.trapped}",
    )
    assert got == [["a.bad -> nowhere"], ["end_", "island"], ["b"]]


# ---- focus ----

def test_focus_list_wraps_and_taps(backend):
    got = lua_json(
        backend,
        "local F = Framework.focus local f = F.new(F.node('list', 3, {wrap = true})) "
        "local f1 = F.move(f, 'up') local f2 = F.move(f1, 'down') local f3, ev = F.tap(f2, 2) local _, ev2 = F.tap(f, 9) "
        "return {F.cursor(f1), F.cursor(f2), F.cursor(f3), ev[2].type, ev[2].index, ev2[1].type}",
    )
    assert got == [3, 1, 2, "activated", 2, "rejected"]


def test_focus_grid_moves_in_four_directions_and_clamps(backend):
    got = lua_json(
        backend,
        "local F = Framework.focus local f = F.new(F.node('grid', 7, {cols = 3})) local seq = {} "
        "for _, d in ipairs({'right', 'right', 'right', 'down', 'down', 'down', 'left', 'up'}) do f = F.move(f, d) seq[#seq + 1] = F.cursor(f) end return seq",
    )
    assert got == [2, 3, 3, 6, 6, 6, 5, 2]


def test_focus_tabs_and_content(backend):
    got = lua_json(
        backend,
        "local F = Framework.focus local root = F.node('tabs', 2, {content = {F.node('list', 2), F.node('list', 3)}}) local f = F.new(root) "
        "local f1, ev = F.move(f, 'right') local f2 = F.move(f1, 'down') local f3 = F.move(f2, 'down') local f4 = F.move(f3, 'up') local f5 = F.move(f4, 'up') "
        "return {ev[1].type, F.cursor(f1), F.cursor(f2), F.cursor(f3), F.cursor(f4), F.current(f5).kind}",
    )
    assert got == ["tab_changed", 2, 1, 2, 1, "tabs"]


def test_focus_modal_opens_and_back_closes(backend):
    got = lua_json(
        backend,
        "local F = Framework.focus local f = F.new(F.node('list', 3)) local m, ev = F.open_modal(f, 2) local m2 = F.move(m, 'down') "
        "local c, cev = F.back(m2) local _, rev = F.back(c) return {#m.stack, ev[1].type, F.cursor(m2), #c.stack, cev[1].type, #rev}",
    )
    assert got == [2, "modal_opened", 2, 1, "modal_closed", 0]


def test_focus_confirm_on_empty_list_is_rejected(backend):
    got = lua_json(backend, "local F = Framework.focus local f = F.new(F.node('list', 0)) local _, ev = F.confirm(f) return {ev[1].type, F.cursor(f)}")
    assert got == ["rejected", 0]


# ---- save ----

def test_save_round_trip_with_migration(backend):
    got = lua_json(
        backend,
        "local S = Framework.save local blob = S.pack(1, {gold = 5, items = {'a'}}) "
        "local ok, st, from = S.unpack(blob, 2, {[1] = function(s) s.gems = 0 return s end}) "
        "return {ok, st.gold, st.gems, from, S.reload_plan(2, 2), S.reload_plan(1, 2)}",
    )
    assert got == [True, 5, 0, 1, "keep", "restart_scene"]


def test_save_refuses_bad_saves(backend):
    got = lua_json(
        backend,
        "local S = Framework.save local blob = S.pack(1, {a = 1}) local bad = string.gsub(blob, '\"a\\\\\":1', '\"a\\\\\":2') "
        "local r = {} r[1] = S.unpack('not json', 1) r[2] = S.unpack(blob, 1, {}) r[3] = S.unpack(bad, 1, {}) "
        "local _, why = S.unpack(S.pack(3, {}), 1, {}) local _, why2 = S.unpack(blob, 2, {}) return {r[1], r[2], r[3], why, why2}",
    )
    assert got[0] is False and got[1] is True and got[2] is False
    assert "newer" in got[3] and "no migration" in got[4]


def test_save_checksum_pinned(backend):
    assert lua_json(backend, "return Framework.save.checksum('Wikipedia')") == 300286872


# ---- view ----

def test_view_validation(backend):
    got = lua_json(
        backend,
        "local V = Framework.view local good = V.make('menu', {t = {type = 'text', text = 'hi'}, l = {type = 'list', items = {'a', {label = 'b'}}, cursor = 2}}) "
        "local r = {V.validate(good)} local bad1 = V.make('menu', {x = {type = 'sparkle'}}) local bad2 = V.make('menu', {l = {type = 'list', items = {'a'}, cursor = 4}}) "
        "local bad3 = V.make('menu', {b = {type = 'bar', value = 9, max = 3}}) "
        "local _, w1 = V.validate(bad1) local _, w2 = V.validate(bad2) local _, w3 = V.validate(bad3) return {r[1], w1, w2, w3}",
    )
    assert got[0] is True
    assert "unknown type" in got[1] and "cursor" in got[2] and "bar value" in got[3]


# ---- the same source text must be what every runtime ran ----

def test_framework_files_are_portable_lua_text():
    for src in framework_sources():
        assert "<const>" not in src.text and "<close>" not in src.text, src.name
    import re
    for src in framework_sources():
        code = re.sub(r"--[^\n]*", "", src.text)
        code = re.sub(r'"(?:\\.|[^"\\\n])*"', '""', code)
        assert not re.search(r"[^/]//[^/]", code), f"{src.name} uses //"
        assert not re.search(r"[<>]{2}|~(?!=)", code), f"{src.name} uses bit operators"
