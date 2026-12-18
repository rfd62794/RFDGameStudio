# Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
"""Migrated game Lua is the same game on every runtime (RNG Option 2, step 2).

Before the migration the engine primitives drew from the VM's built-in random function, so a seed meant a
different sequence on Lua 5.3, Lua 5.4 and fengari. Now they draw from Framework.rng's default
instance: this test loads the real primitives, seeds the default instance and requires all
three runtimes to return the same values, equal to the pinned list below.
"""

import json

import pytest

from studio.framework_runtime import REPO, Source, framework_sources, run_lua
from tests._framework_helpers import BACKEND_PARAMS

pytestmark = pytest.mark.shared

PRIMITIVES = ["action", "entity", "resolution"]
SOURCES = framework_sources() + [
    Source(f"engine/primitives/{n}.lua", (REPO / "engine" / "primitives" / f"{n}.lua").read_text(encoding="utf-8"))
    for n in PRIMITIVES
]

EXPRESSION = (
    "(function() Framework.rng.seed_default(2026) "
    "local out = {ints = {}, ids = {}, picks = {}, weighted = {}, contest = {}} "
    "for _ = 1, 6 do out.ints[#out.ints + 1] = rand_int(1, 100) end "
    "for _ = 1, 3 do out.ids[#out.ids + 1] = generate_id('horse') end "
    "local items = {'a', 'b', 'c', 'd', 'e'} "
    "for _ = 1, 6 do out.picks[#out.picks + 1] = rand_item(items) end "
    "for _ = 1, 6 do out.weighted[#out.weighted + 1] = weighted_choice(items, {1, 2, 3, 4, 5}) end "
    "for _ = 1, 6 do out.contest[#out.contest + 1] = resolve_contest(items, {5, 4, 3, 2, 1}) end "
    "return Framework.json.encode(out) end)()"
)

PINNED = {
    "ints": [46, 31, 66, 62, 16, 22],
    "ids": ["horse_714573", "horse_821267", "horse_364121"],
    "picks": ["a", "a", "d", "b", "a", "a"],
    "weighted": ["c", "d", "e", "d", "a", "c"],
    "contest": [1, 3, 5, 5, 3, 1],
}


@pytest.mark.parametrize("backend", BACKEND_PARAMS)
def test_primitives_draw_the_pinned_sequence(backend):
    got = json.loads(run_lua(backend, SOURCES, EXPRESSION))
    assert got == PINNED
    # Integer results print without a decimal point on every runtime (ids are strings).
    assert all(isinstance(i, int) for i in got["ints"] + got["contest"])
    assert all(s.startswith("horse_") and "." not in s for s in got["ids"])
