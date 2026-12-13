# Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
"""RNG Option 2 parity gate: Lua Framework.rng must equal the TypeScript mulberry32.

Replays tests/fixtures/rng_parity_golden.json (generated from TypeScript by
ts/tools/gen-rng-parity-golden.ts, kept fresh by ts/tests/test_rng_parity_golden.ts)
through engine/framework/rng.lua on every Lua backend: lupa Lua 5.3, lupa Lua 5.4
and fengari. Comparisons are exact: next() is returned scaled by 2^32, which is an
exact integer for a mulberry32 draw.
"""

import json
from pathlib import Path

import pytest

from tests._framework_helpers import BACKEND_PARAMS, lua_json

pytestmark = pytest.mark.shared

GOLDEN = json.loads((Path(__file__).parent / "fixtures" / "rng_parity_golden.json").read_text(encoding="utf-8"))


@pytest.fixture(params=BACKEND_PARAMS)
def backend(request):
    return request.param


def lua_str(s: str) -> str:
    return '"' + "".join("\\%03d" % b for b in s.encode("utf-8")) + '"'


def lua_val(v) -> str:
    if isinstance(v, str):
        return lua_str(v)
    if isinstance(v, bool):
        return "true" if v else "false"
    return repr(float(v))


def lua_list(items) -> str:
    return "{" + ", ".join(lua_val(x) for x in items) + "}"


def as_list(got):
    # The framework JSON encodes an empty Lua table as [] and a nil-only list as [].
    return got if isinstance(got, list) else []


def test_number_seed_streams(backend):
    cases = GOLDEN["streams"]
    body = "local out = {} "
    for i, c in enumerate(cases, 1):
        body += (
            f"do local r = Framework.rng.new({lua_val(c['seed'])}) local t = {{}} "
            f"for k = 1, {len(c['u32'])} do t[k] = Framework.rng.next(r) * 4294967296.0 end out[{i}] = t end "
        )
    got = lua_json(backend, body + "return out")
    assert got == [c["u32"] for c in cases]


def test_integer_and_float_seed_literals_agree(backend):
    got = lua_json(
        backend,
        "local a, b = Framework.rng.new(42), Framework.rng.new(42.0) "
        "return {Framework.rng.next_u32(a), Framework.rng.next_u32(b), Framework.rng.next_u32(a) == Framework.rng.next_u32(b)}",
    )
    seed42 = next(c for c in GOLDEN["streams"] if c["seed"] == 42)
    assert got == [seed42["u32"][0], seed42["u32"][0], True]


def test_string_seed_streams(backend):
    cases = GOLDEN["string_streams"]
    body = "local out = {} "
    for i, c in enumerate(cases, 1):
        body += (
            f"do local r = Framework.rng.new({lua_str(c['seed'])}) local t = {{r.s}} "
            f"for k = 1, {len(c['u32'])} do t[#t + 1] = Framework.rng.next_u32(r) end out[{i}] = t end "
        )
    got = lua_json(backend, body + "return out")
    assert got == [[c["seed_u32"], *c["u32"]] for c in cases]


def test_fnv1a_and_hash_string_vectors(backend):
    ins = [c["input"] for c in GOLDEN["fnv1a"]]
    body = "local f, h = {}, {} "
    for i, s in enumerate(ins, 1):
        body += f"f[{i}] = Framework.rng.fnv1a({lua_str(s)}) h[{i}] = Framework.rng.hash_string({lua_str(s)}) "
    got = lua_json(backend, body + "return {f, h}")
    assert got[0] == [c["hash"] for c in GOLDEN["fnv1a"]]
    assert got[1] == [c["hash"] for c in GOLDEN["hash_string_to_seed"]]


def test_int_derivation(backend):
    for c in GOLDEN["int"]:
        got = lua_json(
            backend,
            f"local r = Framework.rng.new({lua_val(c['seed'])}) local t = {{}} "
            f"for k = 1, {c['n']} do t[k] = Framework.rng.int(r, {c['lo']}, {c['hi']}) end return t",
        )
        assert got == c["values"], c


def test_chance(backend):
    for c in GOLDEN["chance"]:
        got = lua_json(
            backend,
            f"local r = Framework.rng.new({lua_val(c['seed'])}) local t = {{}} "
            f"for k = 1, {c['n']} do t[k] = Framework.rng.chance(r, {c['p']!r}) end return t",
        )
        assert got == c["values"], c


def test_pick(backend):
    for c in GOLDEN["pick"]:
        if not c["list"]:
            got = lua_json(backend, f"local r = Framework.rng.new({lua_val(c['seed'])}) return {{Framework.rng.pick(r, {{}}) == nil}}")
            assert got == [True] and c["values"] == [None]
            continue
        got = lua_json(
            backend,
            f"local r = Framework.rng.new({lua_val(c['seed'])}) local l = {lua_list(c['list'])} local t = {{}} "
            f"for k = 1, {c['n']} do t[k] = Framework.rng.pick(r, l) end return t",
        )
        assert got == c["values"], c


def test_shuffle(backend):
    for c in GOLDEN["shuffle"]:
        got = lua_json(backend, f"local r = Framework.rng.new({lua_val(c['seed'])}) return Framework.rng.shuffle(r, {lua_list(c['list'])})")
        assert got == c["result"], c


def test_mixed_call_order_shares_one_stream(backend):
    m = GOLDEN["mixed"]
    got = lua_json(
        backend,
        f"local r = Framework.rng.new({lua_val(m['seed'])}) local t = {{}} "
        "for k = 1, 8 do t[#t + 1] = Framework.rng.next_u32(r) t[#t + 1] = Framework.rng.int(r, 1, 100) "
        "t[#t + 1] = Framework.rng.chance(r, 0.25) t[#t + 1] = Framework.rng.pick(r, {'a', 'b', 'c', 'd'}) end "
        "return {t, r.s}",
    )
    assert got[0] == [op["value"] for op in m["ops"]]
    assert got[1] == m["state"]


def test_thousand_draw_determinism_hash_and_state(backend):
    for c in GOLDEN["determinism"]:
        got = lua_json(
            backend,
            f"local r = Framework.rng.new({lua_val(c['seed'])}) local fold = 0.0 "
            f"for k = 1, {c['draws']} do fold = (fold * 31.0 + Framework.rng.next_u32(r)) % 4294967296.0 end "
            "return {fold, r.s}",
        )
        assert got == [c["fold"], c["state"]], c
