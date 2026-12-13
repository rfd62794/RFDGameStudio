"""Tests for engine/systems/tutorial.lua — the shared tutorial layer
(scripted steps, locked choices, one-shot hints) added by the Scrapyard
demo 2 directive. Runs every behaviour on lupa.lua53, lupa.lua54 and the
default lupa runtime."""
from __future__ import annotations

import copy
from pathlib import Path

import pytest
import lupa
import lupa.lua53
import lupa.lua54

from studio.executor import _to_python
from studio.loader import load_engine_source

ENGINE_SOURCE = load_engine_source(["tutorial"])

RUNTIME_CLASSES = {
    "lua53": lupa.lua53.LuaRuntime,
    "lua54": lupa.lua54.LuaRuntime,
    "default": lupa.LuaRuntime,
}

DEEP_COPY_LUA = """
function __deepcopy(t)
  if type(t) ~= "table" then return t end
  local c = {}
  for k, v in pairs(t) do c[k] = __deepcopy(v) end
  return c
end
"""


def _to_lua(lua, obj):
    if isinstance(obj, dict):
        return lua.table_from({k: _to_lua(lua, v) for k, v in obj.items()})
    if isinstance(obj, (list, tuple)):
        return lua.table_from([_to_lua(lua, v) for v in obj])
    return obj


def _as_py_list(value):
    if isinstance(value, list):
        return value
    if value == {} or value is None:
        return []
    return value


class TutorialEnv:
    """One Lua runtime with the engine source (primitives + tutorial) loaded."""

    def __init__(self, runtime_cls):
        self.lua = runtime_cls(unpack_returned_tuples=True)
        self.lua.execute(ENGINE_SOURCE)
        self.lua.execute(DEEP_COPY_LUA)

    def call(self, name, *args):
        fn = self.lua.globals()[name]
        converted = [_to_lua(self.lua, a) for a in args]
        return fn(*converted)

    def py(self, value):
        return _to_python(value)

    def snapshot(self, obj):
        return _to_python(self.lua.globals()["__deepcopy"](obj))

    def check(self, script):
        return _as_py_list(self.py(self.call("tutorial_check", script)))

    def view(self, state):
        return self.py(self.call("tutorial_view", state))

    def permits(self, state, signal):
        result = self.call("tutorial_permits", state, signal)
        if result is True:
            return True, None
        if isinstance(result, tuple):
            return bool(result[0]), result[1] if len(result) > 1 else None
        return bool(result), None

    def signal(self, state, sig):
        new_state, events = self.call("tutorial_signal", state, sig)
        return new_state, _as_py_list(self.py(events))


@pytest.fixture(params=list(RUNTIME_CLASSES))
def env(request):
    yield TutorialEnv(RUNTIME_CLASSES[request.param])


def base_script():
    return {
        "version": 1,
        "seed": 94,
        "steps": [
            {
                "id": "meet",
                "mode": "say",
                "lines": ["This is your machine.", "The rival is on the right."],
                "point": {"what": "side", "side": "player"},
            },
            {
                "id": "fight",
                "mode": "choose",
                "allow": {"set": "menu", "id": "fight"},
                "lines": ["Choose Fight, then press A."],
                "expect": {"ignored": True},
            },
            {
                "id": "rake",
                "mode": "choose",
                "allow": {"set": "move", "id": "rake"},
                "lines": ["Pick Rake."],
            },
            {"id": "outro", "mode": "say", "lines": ["The fight is yours."]},
        ],
        "hints": [
            {
                "id": "held",
                "when": {"type": "status_applied", "status": "held"},
                "lines": ["A limb is held."],
            },
            {
                "id": "held_foe",
                "when": {
                    "type": "status_applied",
                    "status": "held",
                    "side": "foe",
                },
                "lines": ["The rival's limb is held."],
            },
            {
                "id": "won",
                "when": {"type": "fight_over", "result": "won"},
                "lines": ["Fight won, take a part."],
            },
        ],
    }


class TestCheck:
    def test_valid_script_has_no_problems(self, env):
        assert env.check(base_script()) == []

    def test_extra_fields_are_ignored(self, env):
        script = base_script()
        script["version"] = 99
        script["steps"][0]["extra"] = {"nested": [1, 2, 3]}
        assert env.check(script) == []

    @pytest.mark.parametrize(
        "mutate,expected",
        [
            (lambda s: s["steps"][0].update(id=s["steps"][1]["id"]), "duplicates id"),
            (lambda s: s["hints"][0].update(id=s["steps"][0]["id"]), "duplicates id"),
            (lambda s: s["hints"][1].update(id=s["hints"][0]["id"]), "duplicates id"),
            (lambda s: s["steps"][0].pop("id"), "has no id"),
            (lambda s: s["hints"][0].pop("id"), "has no id"),
            (lambda s: s["steps"][0].update(mode="dance"), "unknown mode"),
            (lambda s: s["steps"][0].pop("mode"), "unknown mode"),
            (lambda s: s["steps"][1].pop("allow"), "allow.set and allow.id"),
            (lambda s: s["steps"][1]["allow"].update(set="bogus"), "allow.set and allow.id"),
            (lambda s: s["steps"][1]["allow"].pop("id"), "allow.set and allow.id"),
            (
                lambda s: s["steps"][0].update(lines=["a", "b", "c", "d"]),
                "more than 3 lines",
            ),
            (
                lambda s: s["steps"][0].update(lines=["x" * 37]),
                "over 36 characters",
            ),
            (
                lambda s: s.update(
                    steps=[
                        {"id": "a", "mode": "say", "lines": ["1"]},
                        {"id": "b", "mode": "say", "lines": ["2"]},
                        {"id": "c", "mode": "say", "lines": ["3"]},
                        {"id": "d", "mode": "say", "lines": ["4"]},
                        {
                            "id": "e",
                            "mode": "choose",
                            "allow": {"set": "menu", "id": "x"},
                        },
                    ]
                ),
                "say steps in a row",
            ),
            (
                lambda s: s.update(
                    steps=[
                        {"id": "a", "mode": "say", "lines": ["1"]},
                        {"id": "b", "mode": "say", "lines": ["2"]},
                        {"id": "c", "mode": "say", "lines": ["3"]},
                    ]
                ),
                "no choose step among the first 4",
            ),
            (
                lambda s: s["steps"][0]["point"].update(what="bogus"),
                "bad point.what",
            ),
            (
                lambda s: s["steps"][0]["point"].update(side="alien"),
                "bad point.side",
            ),
            (lambda s: s["hints"][0].pop("when"), "has no when"),
            (lambda s: s["hints"][0].update(when={}), "has no when"),
            (lambda s: s["steps"][1]["allow"].update(id=""), "allow.set and allow.id"),
        ],
    )
    def test_check_rejects(self, env, mutate, expected):
        script = base_script()
        mutate(script)
        problems = env.check(script)
        assert problems, f"expected problems containing {expected!r}"
        assert any(expected in p for p in problems), problems


class TestNew:
    def test_new_returns_first_step_state(self, env):
        state = env.call("tutorial_new", base_script())
        view = env.view(state)
        assert view["id"] == "meet"
        assert view["mode"] == "say"

    def test_new_raises_on_invalid_script(self, env):
        script = base_script()
        script["steps"][0]["mode"] = "dance"
        with pytest.raises(Exception):
            env.call("tutorial_new", script)

    def test_only_six_globals(self):
        names = {
            "tutorial_check",
            "tutorial_new",
            "tutorial_view",
            "tutorial_permits",
            "tutorial_signal",
            "tutorial_skip",
        }
        found = set()
        for line in Path("engine/systems/tutorial.lua").read_text(
            encoding="utf-8"
        ).splitlines():
            stripped = line.strip()
            if stripped.startswith("function "):
                found.add(stripped.split()[1].split("(")[0])
        assert found == names


class TestSayStep:
    def test_view_shape(self, env):
        state = env.call("tutorial_new", base_script())
        view = env.view(state)
        assert view["id"] == "meet"
        assert view["mode"] == "say"
        assert view["lines"] == [
            "This is your machine.",
            "The rival is on the right.",
        ]
        assert view["point"] == {"what": "side", "side": "player"}
        assert "allow" not in view

    def test_only_press_permitted(self, env):
        state = env.call("tutorial_new", base_script())
        assert env.permits(state, {"kind": "press"}) == (True, None)
        for sig in (
            {"kind": "choice", "set": "menu", "id": "fight"},
            {"kind": "cancel"},
            {"kind": "inspect"},
            {"kind": "event", "type": "status_applied", "status": "held"},
        ):
            assert env.permits(state, sig) == (False, "locked"), sig

    def test_press_advances_with_step_event(self, env):
        state = env.call("tutorial_new", base_script())
        new_state, events = env.signal(state, {"kind": "press"})
        assert events == [{"type": "tutorial_step", "id": "fight"}]
        assert env.view(new_state)["id"] == "fight"
        assert env.view(new_state)["mode"] == "choose"

    def test_refused_signal_changes_nothing(self, env):
        state = env.call("tutorial_new", base_script())
        new_state, events = env.signal(state, {"kind": "cancel"})
        assert events == []
        assert env.snapshot(new_state) == env.snapshot(state)

    def test_event_during_steps_changes_nothing(self, env):
        state = env.call("tutorial_new", base_script())
        new_state, events = env.signal(
            state, {"kind": "event", "type": "status_applied", "status": "held"}
        )
        assert events == []
        assert env.view(new_state)["id"] == "meet"


class TestChooseStep:
    def _at_choose(self, env):
        state = env.call("tutorial_new", base_script())
        state, _ = env.signal(state, {"kind": "press"})
        return state

    def test_view_has_allow(self, env):
        state = self._at_choose(env)
        view = env.view(state)
        assert view["id"] == "fight"
        assert view["mode"] == "choose"
        assert view["allow"] == {"set": "menu", "id": "fight"}

    def test_only_matching_choice_permitted(self, env):
        state = self._at_choose(env)
        assert env.permits(state, {"kind": "choice", "set": "menu", "id": "fight"}) == (
            True,
            None,
        )
        for sig in (
            {"kind": "press"},
            {"kind": "choice", "set": "menu", "id": "other"},
            {"kind": "choice", "set": "move", "id": "fight"},
            {"kind": "cancel"},
            {"kind": "inspect"},
            {"kind": "event", "type": "x"},
        ):
            assert env.permits(state, sig) == (False, "locked"), sig

    def test_wrong_choice_changes_nothing(self, env):
        state = self._at_choose(env)
        new_state, events = env.signal(
            state, {"kind": "choice", "set": "menu", "id": "wrong"}
        )
        assert events == []
        assert env.view(new_state)["id"] == "fight"

    def test_matching_choice_advances(self, env):
        state = self._at_choose(env)
        new_state, events = env.signal(
            state, {"kind": "choice", "set": "menu", "id": "fight"}
        )
        assert events == [{"type": "tutorial_step", "id": "rake"}]
        assert env.view(new_state)["allow"] == {"set": "move", "id": "rake"}

    def test_second_choose_step(self, env):
        state = self._at_choose(env)
        state, _ = env.signal(state, {"kind": "choice", "set": "menu", "id": "fight"})
        new_state, events = env.signal(state, {"kind": "choice", "set": "move", "id": "rake"})
        assert events == [{"type": "tutorial_step", "id": "outro"}]
        assert env.view(new_state)["mode"] == "say"


class TestDoneAndHints:
    def _finished(self, env):
        state = env.call("tutorial_new", base_script())
        state, _ = env.signal(state, {"kind": "press"})
        state, _ = env.signal(state, {"kind": "choice", "set": "menu", "id": "fight"})
        state, _ = env.signal(state, {"kind": "choice", "set": "move", "id": "rake"})
        state, events = env.signal(state, {"kind": "press"})
        assert events == [{"type": "tutorial_done"}]
        return state

    def test_view_nil_after_done(self, env):
        assert env.view(self._finished(env)) is None

    def test_every_signal_permitted_after_done(self, env):
        state = self._finished(env)
        for sig in (
            {"kind": "press"},
            {"kind": "choice", "set": "anything", "id": "x"},
            {"kind": "cancel"},
            {"kind": "inspect"},
            {"kind": "event", "type": "status_applied", "status": "held"},
        ):
            assert env.permits(state, sig) == (True, None), sig

    def test_done_event_fires_once(self, env):
        state = env.call("tutorial_new", base_script())
        state, _ = env.signal(state, {"kind": "press"})
        state, _ = env.signal(state, {"kind": "choice", "set": "menu", "id": "fight"})
        state, _ = env.signal(state, {"kind": "choice", "set": "move", "id": "rake"})
        state, events = env.signal(state, {"kind": "press"})
        assert events == [{"type": "tutorial_done"}]
        _, events = env.signal(state, {"kind": "press"})
        assert events == []

    def test_hint_fires_on_matching_event(self, env):
        state = self._finished(env)
        state, events = env.signal(
            state, {"kind": "event", "type": "status_applied", "status": "held"}
        )
        assert events == [{"type": "tutorial_hint", "id": "held"}]
        view = env.view(state)
        assert view["id"] == "held"
        assert view["mode"] == "hint"
        assert view["lines"] == ["A limb is held."]

    def test_multiple_matching_hints_queue_in_script_order(self, env):
        state = self._finished(env)
        _, events = env.signal(
            state,
            {
                "kind": "event",
                "type": "status_applied",
                "status": "held",
                "side": "foe",
            },
        )
        assert [e["id"] for e in events] == ["held", "held_foe"]

    def test_hint_fires_once(self, env):
        state = self._finished(env)
        state, events = env.signal(
            state, {"kind": "event", "type": "fight_over", "result": "won"}
        )
        assert events == [{"type": "tutorial_hint", "id": "won"}]
        state, events = env.signal(
            state, {"kind": "event", "type": "fight_over", "result": "won"}
        )
        assert events == []

    def test_unmatched_event_does_nothing(self, env):
        state = self._finished(env)
        new_state, events = env.signal(
            state, {"kind": "event", "type": "status_applied", "status": "staggered"}
        )
        assert events == []
        assert env.view(new_state) is None

    def test_press_dismisses_visible_hint_in_order(self, env):
        state = self._finished(env)
        state, _ = env.signal(
            state,
            {
                "kind": "event",
                "type": "status_applied",
                "status": "held",
                "side": "foe",
            },
        )
        assert env.view(state)["id"] == "held"
        state, events = env.signal(state, {"kind": "press"})
        assert events == []
        assert env.view(state)["id"] == "held_foe"
        state, _ = env.signal(state, {"kind": "press"})
        assert env.view(state) is None

    def test_hint_never_refuses(self, env):
        state = self._finished(env)
        state, _ = env.signal(
            state, {"kind": "event", "type": "status_applied", "status": "held"}
        )
        for sig in (
            {"kind": "press"},
            {"kind": "choice", "set": "x", "id": "y"},
            {"kind": "cancel"},
            {"kind": "inspect"},
        ):
            assert env.permits(state, sig) == (True, None), sig


class TestSkip:
    def test_skip_clears_steps_and_hints(self, env):
        state = env.call("tutorial_new", base_script())
        skipped = env.call("tutorial_skip", state)
        assert env.view(skipped) is None
        for sig in (
            {"kind": "press"},
            {"kind": "choice", "set": "menu", "id": "fight"},
            {"kind": "cancel"},
            {"kind": "inspect"},
            {"kind": "event", "type": "status_applied", "status": "held"},
        ):
            assert env.permits(skipped, sig) == (True, None), sig
        _, events = env.signal(
            skipped,
            {"kind": "event", "type": "status_applied", "status": "held"},
        )
        assert events == []
        assert env.view(skipped) is None

    def test_skip_mid_script(self, env):
        state = env.call("tutorial_new", base_script())
        state, _ = env.signal(state, {"kind": "press"})
        assert env.view(state)["id"] == "fight"
        skipped = env.call("tutorial_skip", state)
        assert env.view(skipped) is None


class TestPurity:
    def test_no_input_mutation(self, env):
        script = base_script()
        state = env.call("tutorial_new", script)
        press = env.lua.table_from({"kind": "press"})
        choice = env.lua.table_from({"kind": "choice", "set": "menu", "id": "fight"})
        event = env.lua.table_from(
            {"kind": "event", "type": "status_applied", "status": "held"}
        )
        snapshots = {
            "state": env.snapshot(state),
            "press": env.snapshot(press),
            "choice": env.snapshot(choice),
            "event": env.snapshot(event),
        }

        env.call("tutorial_check", script)
        env.call("tutorial_view", state)
        env.call("tutorial_permits", state, press)
        env.call("tutorial_permits", state, event)
        env.call("tutorial_signal", state, press)
        env.call("tutorial_signal", state, choice)
        env.call("tutorial_signal", state, event)
        env.call("tutorial_skip", state)

        assert env.snapshot(state) == snapshots["state"]
        assert env.snapshot(press) == snapshots["press"]
        assert env.snapshot(choice) == snapshots["choice"]
        assert env.snapshot(event) == snapshots["event"]
        assert script == base_script()
