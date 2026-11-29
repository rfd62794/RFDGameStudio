"""The Miyoo battle screen for Chimera Scrapyard, run on the real rules.

The engine source, the rules and the screen script share one Lua state, as
hosts/miyoo/src/contract.rs loads them.
"""

import importlib
import random
from pathlib import Path

import pytest

from studio.loader import load_game_files

pytestmark = pytest.mark.chimera_scrapyard

SCREEN = Path(__file__).parent.parent / "hosts" / "miyoo" / "screens" / "chimera_scrapyard.lua"
WIDEST = 39
PANEL_LINES = 4
SLOTS = ("head", "chest", "left_arm", "right_arm", "left_leg", "right_leg")
INTENTS = (
    ["confirm"] * 10
    + ["focus_left", "focus_right", "focus_up", "focus_down"] * 2
    + ["cancel", "select", "tab_prev", "tab_next"]
)


def _runtime(name):
    if name == "default":
        lupa = importlib.import_module("lupa")
    else:
        lupa = pytest.importorskip(f"lupa.{name}")
    return lupa.LuaRuntime(unpack_returned_tuples=True)


@pytest.fixture(scope="module", params=["lua54", "default"])
def runtime_name(request):
    return request.param


class Screen:
    """One screen in its own Lua state."""

    def __init__(self, runtime_name="lua54", seed=7):
        files = load_game_files("chimera_scrapyard")
        self.lua = _runtime(runtime_name)
        self.lua.execute(f"math.randomseed({seed})")
        self.lua.execute(files.engine_source + "\n\n" + files.logic)
        self.screen = self.lua.execute(SCREEN.read_text(encoding="utf-8"))
        table = self.lua.table_from
        self.state = self.screen.new(table(files.data, recursive=True), table(files.ui, recursive=True))

    def press(self, *intents):
        for intent in intents:
            self.screen.handle(self.state, intent)

    def run(self, code):
        """Runs Lua on the screen's state `s`, to set a scene or read it."""
        return self.lua.eval(f"function(s) {code} end")(self.state)

    def view(self):
        return self.screen.view(self.state)

    @property
    def message(self):
        return self.view().battle.message

    @property
    def lines(self):
        panel = self.view().battle.panel
        assert panel.kind == "lines", panel.kind
        return list(panel["items"].values())

    @property
    def cells(self):
        panel = self.view().battle.panel
        assert panel.kind == "grid", panel.kind
        return {c.title: c for c in panel.cells.values()}

    def open_action(self, name, skills=False):
        """From the menu, moves the cursor to the named move or skill and confirms it."""
        self.run("s.mode, s.cursor = 'menu', 1")
        self.press(*(["focus_right"] if skills else []), "confirm")
        for _ in range(8):
            panel = self.view().battle.panel
            cells = list(panel.cells.values())
            if cells[panel.focus - 1].title == name:
                self.press("confirm")
                return
            focus_before = self.run("return s.chosen")
            self.press("focus_right")
            if self.run("return s.chosen") == focus_before:
                break
        raise AssertionError(f"{name} is not listed")

    def read_events(self):
        said = []
        while self.run("return s.mode") == "events":
            said.append(self.message)
            self.press("confirm")
        return said

    def tell(self, events):
        """The lines the screen writes for a turn made of `events` (a Lua list)."""
        self.run(
            f"""local real = take_turn
            take_turn = function(run) take_turn = real; return {{ state = run, events = {events} }} end"""
        )
        self.open_action("Rake")
        self.press("confirm")
        return self.read_events()


@pytest.fixture
def s(runtime_name):
    return Screen(runtime_name)


# ---- one test per difference between the stand-in and the real rules --------------


def test_the_first_view_is_a_fight_on_the_menu(s):
    view = s.view()
    assert view.battle.message == "What will you do?"
    assert view.battle.mine.core.text == "CORE 100/100"
    assert view.battle.theirs.owner == "RIVAL 1"
    assert len(view.battle.theirs.pips) == 6
    assert s.run("return s.run.phase") == "fight"


def test_salvage_offers_only_what_the_rules_allow_and_unwraps(s):
    s.run(
        "s.run.phase = 'won'; s.run.foe.parts.head.health = 0; s.run.foe.parts.head.is_destroyed = true"
        " s.mode, s.pick = 'salvage', 1"
    )
    offered = []
    for _ in range(8):
        offered.append(s.view().battle.panel["items"][2].split("  ")[0])
        s.press("focus_right")
    assert "HEAD" not in offered
    assert set(offered) == {"CHEST", "L ARM", "R ARM", "L LEG", "R LEG"}
    s.press("confirm")
    assert s.run("return s.mode") == "equip"
    assert s.run("return s.run.phase") == "won"
    assert s.run("return #s.run.bag.items") == 1


def test_refit_shows_both_parts_and_equip_keeps_the_run(s):
    s.run("s.run.phase = 'won'; s.run.foe.parts.chest.health = 12; s.mode, s.pick = 'salvage', 2")
    offered = s.run("return s.run.foe.parts.chest.name")
    fitted = s.run("return s.run.player.parts.chest.name")
    s.press("confirm")
    assert s.message == f"Fit the {offered}?"
    assert s.lines[0] == f"NEW {offered} 12/45"
    assert s.lines[1] == f"NOW {fitted} 45/45"
    assert s.lines[3] == "A: fit it   B: keep yours"
    s.press("confirm")
    assert s.run("return s.run.player.parts.chest.name") == offered
    assert s.run("return s.rivals") == 2
    assert s.message == "What will you do?"


def test_keeping_your_part_goes_to_the_next_fight(s):
    s.run("s.run.phase = 'won'; s.mode, s.pick = 'salvage', 2")
    fitted = s.run("return s.run.player.parts.chest.id")
    s.press("confirm", "cancel")
    assert s.run("return s.run.player.parts.chest.id") == fitted
    assert s.run("return s.rivals") == 2


def test_status_core_and_part_damage_are_read_from_the_rules(s):
    said = s.tell(
        "{ { type = 'part_damage', side = 'foe', slot = 'right_arm', amount = 55, health = 0, glancing = false },"
        " { type = 'part_damage', side = 'player', slot = 'right_arm', amount = 55, health = 0, glancing = true },"
        " { type = 'core_damage', side = 'foe', amount = 12, core = 80, source = 'pass_through' },"
        " { type = 'core_damage', side = 'player', amount = 6, core = 80, source = 'skill_cost' },"
        " { type = 'core_damage', side = 'player', amount = 3, core = 80, source = 'recoil' } }"
    )
    assert said == [
        "Foe R ARM takes 55.",
        "Your R ARM takes 55 (glancing).",
        "Foe core takes 12.",
        "You pay 6 core.",
        "Recoil: your core takes 3.",
    ]


def test_a_self_move_targets_yourself_and_can_be_confirmed(s):
    # The foe is left with Ram only, so the chest being repaired survives the turn.
    s.run("for _, p in pairs(s.run.foe.parts) do for k in pairs(p.uses) do p.uses[k] = 0 end end")
    s.run("s.run.player.parts.chest.health = 20")
    s.open_action("Shore Up")
    assert s.lines[0] == "Shore Up > yourself"
    assert s.view().battle.mine.marked == "chest_basic"
    assert s.view().battle.theirs.marked is None
    s.press("confirm")
    assert "Your CHEST repairs 12." in s.read_events()


def test_overclock_aims_at_the_foe(s):
    s.open_action("Overclock", skills=True)
    assert s.lines[0] == "Overclock > foe HEAD"
    assert s.view().battle.theirs.marked is not None
    assert s.view().battle.mine.marked is None


def test_patch_aims_at_your_parts_and_shows_the_heal(s):
    s.run("s.run.player.parts.head.health = 5")
    s.open_action("Patch", skills=True)
    assert s.lines[0] == "Patch > your HEAD"
    assert s.lines[2] == "A: heals 15"
    s.press("focus_right")
    assert s.lines[2] == "Not damaged."


@pytest.mark.parametrize("move, part", [("target_lock", "head_tactical"), ("brace", "head_iron")])
def test_utility_and_guard_moves_both_name_yourself(s, move, part):
    s.run(
        f"""for seed = 1, 500 do
          local p = generate_foe({{ seed = seed, fight_no = 0 }}).parts.head
          if p.id == '{part}' then s.run.player.parts.head = p; return end
        end
        error('no such head')"""
    )
    s.open_action({"target_lock": "Target Lock", "brace": "Brace"}[move])
    assert s.lines[0].endswith(" > yourself")
    assert s.lines[2] == "A: use it"


def test_unlimited_uses_are_not_counted_and_skills_are_labelled(s):
    s.run("s.mode, s.list, s.chosen = 'list', 'moves', 7")
    ram = s.cells["Ram"]
    assert (ram.note, ram.detail) == ("", "Core")
    s.run("s.list, s.chosen = 'skills', 1")
    assert s.cells["Patch"].detail == "Skill"
    assert s.cells["Overclock"].detail == "Skill, 6 core"
    assert s.cells["Patch"].note == "2/2"


def test_an_attack_target_shows_the_glance_chance(s):
    s.open_action("Rake")
    row = s.run("return list_targets(s.run, 'rake')[1]")
    assert s.lines[2] == (
        f"HIT {row.hit_chance}% GLANCE {row.glance_chance}%  PART {row.part_damage}  CORE {row.core_damage}"
    )


def test_a_lost_action_is_said(s):
    said = s.tell(
        "{ { type = 'action_lost', side = 'player', id = 'rake', reason = 'limb held' },"
        " { type = 'action_lost', side = 'player', id = 'piston_slam', reason = 'part destroyed' },"
        " { type = 'action_lost', side = 'player', id = 'overclock', reason = 'core not exposed' } }"
    )
    assert said[0] == "Your Rake fails: limb held."
    assert said[1] == "Your Piston Slam fails: part destroyed."
    assert said[2] == "Your Overclock fails: core not exposed."


def test_every_status_is_said_with_its_slot_and_amount(s):
    said = s.tell(
        "{ { type = 'status_applied', side = 'player', status = 'lock', amount = 30 },"
        " { type = 'status_applied', side = 'foe', status = 'brace', amount = 65 },"
        " { type = 'status_applied', side = 'foe', status = 'evade', amount = 30 },"
        " { type = 'status_applied', side = 'player', status = 'repair', slot = 'chest', amount = 12 },"
        " { type = 'status_applied', side = 'player', status = 'restore', amount = 12 },"
        " { type = 'status_applied', side = 'foe', status = 'held', slot = 'left_arm' },"
        " { type = 'status_applied', side = 'player', status = 'staggered' } }"
    )
    assert said == [
        "You take aim: +30.",
        "Foe braces: damage -65%.",
        "Foe dodges better: +30.",
        "Your CHEST repairs 12.",
        "Your core restores 12.",
        "Foe L ARM is held!",
        "You are staggered!",
    ]


def test_the_end_says_the_turn_limit_and_each_unlock(s):
    said = s.tell(
        "{ { type = 'fight_over', result = 'won', reason = 'turn_limit', turn = 60, unlocked = { 'reboot' } } }"
    )
    assert said == ["Turn limit reached: YOU WIN.", "Skill unlocked: Reboot."]


def test_a_real_last_hit_wins_and_unlocks(s):
    s.run("s.run.foe.core = 1; s.run.player.core = 999; s.run.player.core_max = 999")
    for _ in range(10):
        # Rake on the chest, half of which reaches the core.
        s.open_action("Rake")
        s.press("focus_right", "confirm")
        said = s.read_events()
        if s.run("return s.run.phase") == "won":
            break
    assert said[-2:] == ["YOU WIN.", "Skill unlocked: Reboot."]
    assert s.message == "YOU WIN. Take a part?"


def test_effects_are_tagged_on_the_target_and_inspect_screens(s):
    s.run(
        "local e = s.run.foe.status; e.brace, e.lock, e.evade = 50, 30, 30;"
        " e.staggered = s.run.turn_no + 1; e.held.left_arm = s.run.turn_no + 1"
    )
    s.open_action("Rake")
    tags = s.lines[3]
    assert tags.startswith("Foe: ") and len(tags) <= WIDEST
    for word in ("brace", "lock", "evad", "stagger"):
        assert word in tags
    s.run("local e = s.run.foe.status; e.brace, e.lock, e.evade, e.staggered = 50, 0, 0, 0; e.held = {}")
    assert s.lines[3] == "Foe: braced"
    s.press("select", "tab_next")
    assert s.view().footer == "Foe: braced"


def test_the_menu_counts_down_the_last_ten_turns(s):
    s.run("s.run.turn_no = 49")
    assert s.message == "What will you do?"
    s.run("s.run.turn_no = 50")
    assert s.message == "What will you do? (10 turns left)"
    s.run("s.run.turn_no = 59")
    assert s.message == "What will you do? (1 turn left)"


def test_a_refusal_shows_its_reason_and_keeps_the_run(s):
    s.open_action("Rake")
    s.press("focus_left")
    assert s.lines[2] == "Core not exposed."
    s.press("confirm")
    assert s.message == "Core not exposed."
    assert s.run("return s.run.turn_no") == 0
    s.run("take_turn = function(run) return { state = run, events = { { type = 'invalid', reason = 'run is over' } } } end")
    s.press("focus_right", "confirm")
    assert s.message == "Run is over."
    assert s.run("return s.mode") == "targets"


def test_a_loss_starts_a_new_run(s):
    s.run("s.run.phase = 'lost'; s.mode = 'lost'")
    assert s.message == "YOU LOSE."
    s.press("confirm")
    assert (s.run("return s.rivals"), s.message) == (1, "What will you do?")


def test_the_screen_version_moved_with_its_state(s):
    assert s.screen.version == 3


# ---- playback: the picture follows the words --------------------------------------


def _picture(screen):
    battle = screen.view().battle
    return tuple(
        (
            side.core.text,
            tuple(pip.share for pip in side.pips.values()),
            tuple(sorted(side.figure.broken.values())),
        )
        for side in (battle.mine, battle.theirs)
    )


def test_each_event_changes_the_picture_only_when_it_is_told(s):
    start = _picture(s)
    s.run(
        """local real = take_turn
        take_turn = function(run)
          take_turn = real
          local after = {}
          for k, v in pairs(run) do after[k] = v end
          return { state = after, events = {
            { type = 'skill', side = 'player', id = 'overclock' },
            { type = 'core_damage', side = 'player', amount = 6, core = 94, source = 'skill_cost' },
            { type = 'part_damage', side = 'foe', slot = 'head', amount = 30, health = 0, glancing = false },
            { type = 'part_destroyed', side = 'foe', slot = 'head' },
            { type = 'core_damage', side = 'foe', amount = 15, core = 15, source = 'pass_through' },
          } }
        end"""
    )
    s.open_action("Rake")
    s.press("confirm")
    seen = []
    while s.run("return s.mode") == "events":
        seen.append((s.message, _picture(s)))
        s.press("confirm")
    (mine, theirs) = start
    assert seen[0][1] == start
    assert seen[1][1][0][0] == "CORE 94/100" and seen[1][1][1] == theirs
    assert seen[2][1][1][1][0] == 0 and seen[2][1][1][2] == () and seen[2][1][1][0] == theirs[0]
    assert len(seen[3][1][1][2]) == 1 and seen[3][1][1][0] == theirs[0]
    assert seen[4][1][1][0].startswith("CORE 15/")


def test_a_told_turn_ends_on_the_state_the_rules_returned():
    checked = 0
    for seed in range(1, 31):
        screen = Screen("lua54", seed)
        for _ in range(70):
            if screen.run("return s.run.phase") != "fight":
                break
            name, at = _best(screen)
            before = _picture(screen)
            screen.open_action(name)
            aim = screen.run("return s.aim")
            screen.press(*(["focus_right" if at > aim else "focus_left"] * abs(at - aim)), "confirm")
            first = screen.run("return s.queue[1].event.type")
            if first in ("move", "skill"):
                assert _picture(screen) == before, f"seed {seed}: the end showed before it was told"
            while screen.run("return s.at < #s.queue"):
                screen.press("confirm")
            told = _picture(screen)
            screen.run("s.mode = 'menu'")
            assert told == _picture(screen), f"seed {seed}"
            screen.run("s.mode = 'events'")
            screen.press("confirm")
            checked += 1
    assert checked > 100


# ---- the walk ---------------------------------------------------------------------


def _check(screen, what):
    view = screen.view()
    if view.battle is None:
        assert len(view.footer) <= 40, f"{what}: {view.footer}"
        assert len(view.status) <= WIDEST, f"{what}: {view.status}"
        return
    battle = view.battle
    assert len(battle.message) <= WIDEST, f"{what}: {battle.message}"
    if battle.panel.kind == "lines":
        lines = list(battle.panel["items"].values())
        assert len(lines) <= PANEL_LINES, f"{what}: {lines}"
        assert all(len(line) <= WIDEST for line in lines), f"{what}: {lines}"
    elif battle.panel.kind == "grid":
        for cell in battle.panel.cells.values():
            assert len(cell.detail) <= 18, f"{what}: {cell.detail}"
            assert len(cell.title) <= 12, f"{what}: {cell.title}"


def test_pseudo_random_play_never_fails_and_reaches_every_screen():
    reached = set()
    for seed in range(1, 51):
        screen = Screen("lua54", seed)
        pick = random.Random(seed)
        mode = screen.lua.eval("function(s) return s.mode end")
        for step in range(400):
            intent = pick.choice(INTENTS)
            screen.press(intent)
            reached.add(mode(screen.state))
            _check(screen, f"seed {seed} step {step} {intent}")
    assert {"menu", "list", "targets", "events", "salvage", "equip", "lost"} <= reached


def _best(screen):
    """The strongest attack by hit chance times damage: its id and target row number."""
    return screen.run(
        """local best, id, at = -1, nil, nil
        for _, m in ipairs(list_moves(s.run, 'player')) do
          if m.usable and m.power > 0 then
            for i, row in ipairs(list_targets(s.run, m.id)) do
              local v = row.hit_chance * (row.part_damage + row.core_damage)
              if row.allowed and v > best then best, id, at = v, m.name, i end
            end
          end
        end
        return id, at"""
    )


def test_a_whole_fight_is_won_salvaged_refitted_and_followed_by_the_next():
    won = 0
    for seed in range(1, 21):
        screen = Screen("lua54", seed)
        for _ in range(70):
            if screen.run("return s.run.phase") != "fight":
                break
            name, at = _best(screen)
            screen.open_action(name)
            aim = screen.run("return s.aim")
            screen.press(*(["focus_right" if at > aim else "focus_left"] * abs(at - aim)), "confirm")
            _check(screen, f"seed {seed}")
            screen.read_events()
        if screen.run("return s.run.phase") != "won":
            continue
        won += 1
        assert screen.message == "YOU WIN. Take a part?"
        screen.press("confirm")
        part = screen.run("return s.offer.id")
        slot = screen.run("return s.offer.slot")
        screen.press("confirm")
        assert screen.run(f"return s.run.player.parts.{slot}.id") == part
        assert (screen.run("return s.rivals"), screen.run("return s.run.phase")) == (2, "fight")
    assert won > 0
