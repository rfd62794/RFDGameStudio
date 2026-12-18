# Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
"""Framework.rng.random / default_random / seed_default: the math.random replacement (RNG Option 2, step 2).

The draws are derived from the TypeScript-pinned mulberry32 stream (tests/test_rng_parity.py), so
this file pins what is new: math.random's argument forms, the integer subtype, the empty-range
errors, and the default instance a host reseeds. Runs on Lua 5.3, Lua 5.4 and fengari.
"""

import json
import math
from pathlib import Path

import pytest

from tests._framework_helpers import BACKEND_PARAMS, lua_json

pytestmark = pytest.mark.shared

GOLDEN = json.loads((Path(__file__).parent / "fixtures" / "rng_parity_golden.json").read_text(encoding="utf-8"))
SEED42 = next(c for c in GOLDEN["streams"] if c["seed"] == 42)["u32"]


@pytest.fixture(params=BACKEND_PARAMS)
def backend(request):
    return request.param


def expect_int(i, lo, hi):
    return lo + math.floor(SEED42[i] / 4294967296 * (hi - lo + 1))


def test_random_forms_follow_the_pinned_stream(backend):
    got = lua_json(
        backend,
        "local r = Framework.rng.new(42) "
        "return {Framework.rng.random(r) * 4294967296.0, Framework.rng.random(r, 6), Framework.rng.random(r, 10, 20), "
        "Framework.rng.random(r, -5, 5), Framework.rng.random(r, 100000, 999999)}",
    )
    assert got == [
        SEED42[0],  # a float draw scaled by 2^32 is an exact integer
        expect_int(1, 1, 6),
        expect_int(2, 10, 20),
        expect_int(3, -5, 5),
        expect_int(4, 100000, 999999),
    ]


def test_default_random_draws_the_default_instance(backend):
    got = lua_json(
        backend,
        "Framework.rng.seed_default(42) "
        "return {Framework.rng.default_random() * 4294967296.0, Framework.rng.default_random(6), Framework.rng.default_random(10, 20), "
        "Framework.rng.default.s ~= nil}",
    )
    assert got == [SEED42[0], expect_int(1, 1, 6), expect_int(2, 10, 20), True]


def test_seed_default_reseeds_in_place_and_repeats(backend):
    got = lua_json(
        backend,
        "local d = Framework.rng.default "
        "Framework.rng.seed_default(7) local a = {Framework.rng.default_random(1000), Framework.rng.default_random(1000)} "
        "local same = Framework.rng.seed_default(7) == d and Framework.rng.default == d "
        "local b = {Framework.rng.default_random(1000), Framework.rng.default_random(1000)} "
        "Framework.rng.seed_default(8) local c = Framework.rng.default_random(1000000) "
        "return {a[1] == b[1], a[2] == b[2], same, c ~= a[1]}",
    )
    assert got == [True, True, True, True]


def test_seed_default_matches_new_with_the_same_seed(backend):
    got = lua_json(
        backend,
        "Framework.rng.seed_default('run-1') local r = Framework.rng.new('run-1') "
        "local ok = true for _ = 1, 50 do "
        "if Framework.rng.default_random(1, 1000) ~= Framework.rng.random(r, 1, 1000) then ok = false end end "
        "return ok",
    )
    assert got is True


def test_integer_results_are_integers_not_floats(backend):
    # "id_" .. n must print 7, never 7.0, on every runtime; (m) and (m, n) are integers, () is a float.
    got = lua_json(
        backend,
        "local r = Framework.rng.new(1) "
        "local n = Framework.rng.random(r, 100000, 999999) local k = Framework.rng.random(r, 6) "
        "return {math.type(n), math.type(k), math.type(Framework.rng.random(r)), math.type(Framework.rng.default_random(3)), "
        "tostring(n) == tostring(math.floor(n)), (('id_' .. k):find('%.')) == nil}",
    )
    assert got == ["integer", "integer", "float", "integer", True, True]


def test_ranges_are_inclusive_and_covered(backend):
    got = lua_json(
        backend,
        "local r = Framework.rng.new(99) local seen, lo, hi = {}, 99, -99 "
        "for _ = 1, 3000 do local v = Framework.rng.random(r, -1, 2) seen[v] = true lo = math.min(lo, v) hi = math.max(hi, v) end "
        "local f = true for _ = 1, 3000 do local v = Framework.rng.random(r) if v < 0 or v >= 1 then f = false end end "
        "return {lo, hi, seen[-1] == true and seen[0] == true and seen[1] == true and seen[2] == true, f, Framework.rng.random(r, 1), Framework.rng.random(r, 4, 4)}",
    )
    assert got == [-1, 2, True, True, 1, 4]


def test_empty_range_and_bad_instance_are_errors(backend):
    got = lua_json(
        backend,
        "local r = Framework.rng.new(1) "
        "local a = pcall(Framework.rng.random, r, 0) local b = pcall(Framework.rng.random, r, 5, 1) "
        "local c = pcall(Framework.rng.random, nil, 6) local d = pcall(Framework.rng.default_random, 0) "
        "local e = pcall(Framework.rng.default_random, 'x') local ok = pcall(Framework.rng.random, r, 1, 1) "
        "return {a, b, c, d, e, ok}",
    )
    assert got == [False, False, False, False, False, True]


def test_default_instance_state_is_a_plain_saveable_table(backend):
    got = lua_json(
        backend,
        "Framework.rng.seed_default(5) Framework.rng.default_random() "
        "local saved = Framework.rng.default.s "
        "local a = Framework.rng.default_random(1000000) "
        "Framework.rng.default.s = saved local b = Framework.rng.default_random(1000000) "
        "return {a == b, type(saved)}",
    )
    assert got == [True, "number"]
