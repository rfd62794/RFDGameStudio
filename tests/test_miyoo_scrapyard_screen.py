"""The Miyoo battle screen for Chimera Scrapyard, run on the real rules.

The engine source, the rules and the screen script share one Lua state, as
hosts/core/src/contract.rs loads them.
"""

import hashlib
import json
import importlib
import random
from pathlib import Path

import pytest

from studio.loader import load_game_files

pytestmark = pytest.mark.chimera_scrapyard

REPO = Path(__file__).parent.parent
SCREEN = REPO / "hosts" / "miyoo" / "screens" / "chimera_scrapyard.lua"
# The framework files and the game's saved-shape files the host loads for a
# game that declares saving, in the order hosts/core/src/contract.rs loads them.
FRAMEWORK = [REPO / "engine" / "framework" / f"{name}.lua" for name in ("json", "save")]
SAVE_LUA = sorted((REPO / "games" / "chimera_scrapyard" / "save").glob("*.lua"))
FIXTURES = Path(__file__).parent / "fixtures" / "save" / "scrapyard"
WIDEST = 39
PANEL_LINES = 4
SLOTS = ("head", "chest", "left_arm", "right_arm", "left_leg", "right_leg")
INTENTS = (
    ["confirm"] * 10
    + ["focus_left", "focus_right", "focus_up", "focus_down"] * 2
    + ["cancel", "select", "tab_prev", "tab_next", "start", "home"]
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
    """One screen in its own Lua state. It starts in the first fight of the first
    ladder, or with `at="title"` where the game itself starts."""

    def __init__(self, runtime_name="lua54", seed=7, at="fight", saved=None, talk_file=True):
        files = load_game_files("chimera_scrapyard")
        self.lua = _runtime(runtime_name)
        self.lua.execute(f"math.randomseed({seed}); SEED = {seed}")
        sources = [files.engine_source, files.logic]
        sources += [path.read_text(encoding="utf-8") for path in FRAMEWORK]
        sources += [path.read_text(encoding="utf-8") for path in SAVE_LUA]
        self.lua.execute("\n\n".join(sources))
        self.screen = self.lua.execute(SCREEN.read_text(encoding="utf-8"))
        table = self.lua.table_from
        self.state = self.screen.new(table(files.data, recursive=True),
                                     table(files.ui, recursive=True),
                                     table(saved or {}))
        if not talk_file:
            self.run("s.speech = nil")
        if at == "fight":
            # The ladder game's help and its first ladder, then past what is
            # said as the fight opens.
            self.old_help()
            self.press("confirm", "confirm", "confirm", "confirm")
            self.hear()

    def old_help(self):
        """The first page of the help that leads into a fresh ladder run, as New
        game opened it before it played the story. No button leads there now: the
        ladder game is reached by going on with a saved run."""
        if self.mode == "title" and self.run("return s.page") == 1:
            self.press("confirm")
        self.run("s.mode, s.page, s.back, s.guided, s.note = 'howto', 1, 'new_run', true, nil")

    @property
    def mode(self):
        return self.run("return s.mode")

    def hear(self, card=True):
        """Presses past what is being said, and past the comparison card that
        follows it unless `card` is False; the lines."""
        said = []
        while self.mode == "talk":
            said.append(self.message)
            self.press("confirm")
        if card and self.mode == "card":
            self.press("confirm")
        return said

    def tick(self, most=1000):
        """What the host does while no button is pressed: ticks while asked to."""
        ticks = 0
        while self.view().tick and ticks < most:
            self.press("tick")
            ticks += 1
        return ticks

    def force_loss(self):
        """Rigs the fight in hand into a loss and reads to its end: a setup
        shortcut that rewrites the cores directly, not play — a test that wants
        a loss as evidence must lose by real inputs instead."""
        self.run("s.run.player.core = 1; s.run.foe.core = 9999; s.run.foe.core_max = 9999")
        for _ in range(1000):
            if self.mode == "lost":
                return
            self.press("confirm")
        raise AssertionError(f"never lost: {self.mode}")

    def win(self):
        """Wins the fight in hand and reads to its end."""
        self.run("s.run.foe.core = 1; s.run.player.core = 9999; s.run.player.core_max = 9999")
        for _ in range(1000):
            if self.mode not in ("talk", "card", "menu", "list", "targets", "events"):
                return
            self.press("confirm")
        raise AssertionError(f"never won: {self.mode}")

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
        """What is being told: the message line, or readable words in the big box."""
        battle = self.view().battle
        if self.mode == "events":
            # An impact frame holds the press line as its message and the words
            # alone in its panel; every other shot holds the words after the press.
            if battle.shot == "impact":
                return self.lines[0]
            return self.lines[1] if len(self.lines) > 1 else ""
        return self.lines[0] if battle.speaker else battle.message

    @property
    def speaker(self):
        return self.view().battle.speaker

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
        """From the menu, moves the cursor to the named move or skill and confirms
        it, leaving the aim on the first target the rules allow."""
        self.run("s.mode, s.cursor = 'menu', 1")
        self.press(*(["focus_right"] if skills else []), "confirm")
        self.run("s.chosen = 1")
        for _ in range(40):
            panel = self.view().battle.panel
            cells = list(panel.cells.values())
            if cells[panel.focus - 1].title == name:
                self.press("confirm")
                self.run(
                    """if s.mode ~= 'targets' then return end
                    for i, row in ipairs(list_targets(s.run, s.action.id)) do
                      if row.allowed then s.aim = i; return end
                    end"""
                )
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


def test_the_first_fight_of_a_ladder_opens_on_the_menu(s):
    view = s.view()
    assert view.battle.message == "What will you do?"
    assert list(view.battle.panel["items"].values()) == ["Fight", "Skill", "Look", "Quit"]
    assert view.battle.mine.core.text == "CORE 100/100"
    assert view.battle.theirs.owner == "Wobble 1/4"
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
    offered, most = s.run("return s.run.foe.parts.chest.name, s.run.foe.parts.chest.max_health")
    s.press("confirm")
    assert s.message == f"New: {offered}"
    cells = list(s.view().battle.panel.cells.values())
    assert [(c.title, c.detail) for c in cells] == [
        ("Use new", f"CHEST  12/{most}"), ("Keep mine", "CHEST  45/45")]
    # Your part is in better shape, so keeping it is highlighted.
    assert s.view().battle.panel.focus == 2
    s.press("focus_left", "confirm")
    assert s.run("return s.run.player.parts.chest.name") == offered
    # The beaten one has a word about the part taken, then the camp.
    assert s.hear() == ["It shakes at night."]
    assert s.mode == "camp"


def test_a_better_new_part_is_the_highlighted_choice(s):
    s.run("s.run.player.parts.chest.health = 5; s.run.phase = 'won'; s.mode, s.pick = 'salvage', 2")
    offered = s.run("return s.run.foe.parts.chest.health")
    s.press("confirm")
    assert s.view().battle.panel.focus == 1
    s.press("confirm")
    assert s.run("return s.run.player.parts.chest.health") == offered


def test_keeping_your_part_goes_on_to_the_next_fight(s):
    s.run("s.run.phase = 'won'; s.mode, s.pick = 'salvage', 2")
    fitted = s.run("return s.run.player.parts.chest.id")
    s.press("confirm", "cancel")
    assert s.run("return s.run.player.parts.chest.id") == fitted
    assert (s.mode, s.message) == ("camp", "Fight 1 of 4 won!")
    s.run("s.cursor = 1")
    s.press("confirm")
    assert s.view().battle.theirs.owner == "Clank 2/4"
    # Clank's first meeting is told from the talk file, page by page.
    assert s.hear() == ["CLANK SAW THE BOLT.", "You could just tell us.", "THEN YOU WOULD LEAVE."]
    assert s.message == "What will you do?"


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
        "Your R ARM takes 55 (just a bit).",
        "Foe CORE takes 12.",
        "You use 6 CORE.",
        "Bump! Your CORE takes 3.",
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
    assert "Your CHEST heals 12." in s.read_events()


def test_overclock_aims_at_the_foe(s):
    s.open_action("Overclock", skills=True)
    assert s.lines[0] == "Overclock > foe HEAD"
    assert s.view().battle.theirs.marked is not None
    assert s.view().battle.mine.marked is None


def test_patch_aims_at_your_parts_and_shows_the_heal(s):
    s.run("s.run.player.parts.head.health = 5")
    s.open_action("Patch", skills=True)
    assert s.lines[0] == "Patch > your HEAD"
    assert s.lines[2] == "Press A to heal 15."
    s.press("focus_right")
    assert s.lines[2] == "That part is not hurt."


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
    assert s.lines[2] == "Press A to use it."


def test_unlimited_uses_are_not_counted_and_skills_are_labelled(s):
    s.run("s.mode, s.list, s.chosen = 'list', 'moves', #list_moves(s.run, 'player')")
    ram = s.cells["Ram"]
    assert (ram.note, ram.detail) == ("", "Core")
    s.run("s.list, s.chosen = 'skills', 1")
    assert s.cells["Patch"].detail == "Skill"
    assert s.cells["Overclock"].detail == "Costs 6 CORE"
    assert s.cells["Patch"].note == "2/2"


def test_an_attack_target_shows_the_chance_and_the_damage(s):
    s.open_action("Rake")
    row = s.run("return list_targets(s.run, 'rake')[s.aim]")
    assert s.lines[2] == f"Hit {row.hit_chance}%  PART {row.part_damage}  CORE {row.core_damage}"


def test_a_lost_action_is_said(s):
    said = s.tell(
        "{ { type = 'action_lost', side = 'player', id = 'rake', reason = 'limb held' },"
        " { type = 'action_lost', side = 'player', id = 'piston_slam', reason = 'part destroyed' },"
        " { type = 'action_lost', side = 'player', id = 'overclock', reason = 'core not exposed' } }"
    )
    assert said[0] == "Your Rake did not work."
    assert said[1] == "Your Piston Slam did not work."
    assert said[2] == "Your Overclock did not work."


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
        "You aim well!",
        "Foe gets ready to block.",
        "Foe gets ready to dodge.",
        "Your CHEST heals 12.",
        "Your CORE heals 12.",
        "Foe L ARM is stuck!",
        "You wobble!",
        # The remark the healing earns, after the turn is told.
        "There. Better.",
    ]


def test_the_end_says_the_turn_limit_and_names_no_skill_you_cannot_pick(s):
    said = s.tell(
        "{ { type = 'fight_over', result = 'won', reason = 'turn_limit', turn = 60, unlocked = { 'reboot' } } }"
    )
    assert said[0] == "Time is up. YOU WIN!"
    # The first win's two pages, and no hint of a lost thing.
    assert said[1:] == ["Good. Take what you need.", "...Did we ask?"]


def test_a_real_last_hit_wins_and_offers_a_part(s):
    s.run("s.run.foe.core = 1; s.run.player.core = 999; s.run.player.core_max = 999")
    for _ in range(10):
        # Rake on the chest, half of which reaches the core.
        s.open_action("Rake")
        s.press("focus_right", "confirm")
        said = s.read_events()
        if s.run("return s.run.phase") == "won":
            break
    assert said[-3] == "YOU WIN!"
    assert said[-2:] == ["Good. Take what you need.", "...Did we ask?"]
    assert s.message == "YOU WIN! Take a part?"


def test_effects_are_tagged_on_the_target_and_inspect_screens(s):
    s.run(
        "local e = s.run.foe.status; e.brace, e.lock, e.evade = 50, 30, 30;"
        " e.staggered = s.run.turn_no + 1; e.held.left_arm = s.run.turn_no + 1"
    )
    s.open_action("Rake")
    tags = s.lines[3]
    assert tags.startswith("Foe: ") and len(tags) <= WIDEST
    for word in ("block", "aim", "dodg", "wobbl"):
        assert word in tags
    s.run("local e = s.run.foe.status; e.brace, e.lock, e.evade, e.staggered = 50, 0, 0, 0; e.held = {}")
    assert s.lines[3] == "Foe: blocking"
    s.press("select", "tab_next")
    assert s.view().footer == "Foe: blocking"


def test_the_menu_counts_down_the_last_ten_turns(s):
    s.run("s.run.turn_no = 49")
    assert s.message == "What will you do?"
    s.run("s.run.turn_no = 50")
    assert s.message == "10 turns left!"
    s.run("s.run.turn_no = 59")
    assert s.message == "1 turn left!"


def test_a_refusal_is_said_once_and_keeps_the_run(s):
    s.open_action("Rake")
    s.run("s.aim = 7")
    shut = "CORE is shut. Break the CHEST!"
    assert (s.message, s.lines[2]) == ("Pick a part. B: back", shut)
    s.press("confirm")
    assert (s.message, s.lines[2]) == (shut, "Pick another part.")
    assert s.run("return s.run.turn_no") == 0
    s.run("take_turn = function(run) return { state = run, events = { { type = 'invalid', reason = 'run is over' } } } end")
    s.press("focus_right", "confirm")
    assert s.message == "Run is over."
    assert s.mode == "targets"


def test_the_screen_version_moved_with_its_state(s):
    assert s.screen.version == 10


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
        if view.backdrop is not None:
            assert view.skin == "pocket", what
            if view.menu is not None:
                items = list(view.menu["items"].values())
                assert all(len(i) <= 18 for i in items), f"{what}: {items}"
            if view.prompt is not None:
                assert len(view.prompt) <= WIDEST, f"{what}: {view.prompt}"
            for bot in (view.crowd or {}).values():
                assert len(list(bot.figure.parts.values())) == len(SLOTS), what
            return
        assert len(view.footer) <= 40, f"{what}: {view.footer}"
        assert len(view.status) <= WIDEST, f"{what}: {view.status}"
        assert all(len(a) <= 18 for a in view.actions.values()), what
        return
    battle = view.battle
    assert len(battle.message) <= WIDEST, f"{what}: {battle.message}"
    for side in (battle.mine, battle.theirs):
        assert len(side.owner) <= 19, f"{what}: {side.owner}"
    if battle.panel.kind == "lines":
        lines = list(battle.panel["items"].values())
        assert len(lines) <= PANEL_LINES, f"{what}: {lines}"
        assert all(len(line) <= WIDEST for line in lines), f"{what}: {lines}"
    elif battle.panel.kind == "grid":
        for cell in battle.panel.cells.values():
            assert len(cell.detail) <= 18, f"{what}: {cell.detail}"
            # Beside a note there is room for 12 letters, alone for 17.
            room = 12 if cell.note else 17
            assert len(cell.title) <= room, f"{what}: {cell.title} {cell.note}"
    else:
        items = list(battle.panel["items"].values())
        assert all(len(item) <= 12 for item in items), f"{what}: {items}"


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


def _weakest(screen):
    """The weakest positive attack by hit chance times damage: its name and target row number."""
    return screen.run(
        """local worst, id, at = nil, nil, nil
        for _, m in ipairs(list_moves(s.run, 'player')) do
          if m.usable and m.power > 0 then
            for i, row in ipairs(list_targets(s.run, m.id)) do
              local v = row.hit_chance * (row.part_damage + row.core_damage)
              if row.allowed and v > 0 and (worst == nil or v < worst) then worst, id, at = v, m.name, i end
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
        if screen.mode != "salvage":
            continue  # every foe part destroyed: nothing to take, straight to camp
        won += 1
        assert screen.message == "YOU WIN! Take a part?"
        screen.press("confirm")
        part = screen.run("return s.offer.id")
        slot = screen.run("return s.offer.slot")
        screen.run("s.choice = 1")
        screen.press("confirm")
        assert screen.run(f"return s.run.player.parts.{slot}.id") == part
        screen.hear()
        assert screen.mode == "camp"
        screen.run("s.cursor = 1")
        screen.press("confirm")
        assert screen.run("return s.run.ladder.rung") == 2
        assert screen.run("return s.run.phase") == "fight"
    assert won > 0


def test_pseudo_random_play_and_a_fight_lost_on_purpose_reach_every_screen():
    reached = set()
    # `home` drops the run wherever it lands, like a real player it stays rare.
    moves = [intent for intent in INTENTS if intent != "home"] * 4 + ["home", "tick"]
    for seed in range(1, 101):
        screen = Screen("lua54", seed, at="title")
        pick = random.Random(seed)
        mode = screen.lua.eval("function(s) return s.mode end")
        for step in range(600):
            intent = pick.choice(moves)
            guided = screen.run("return s.guided")
            screen.press(intent)
            reached.add(mode(screen.state))
            _check(screen, f"seed {seed} step {step} {intent}")
            # The first 80 walks are the ladder game's: there New game leads to a fresh run as
            # it did before the story, through the help the first time. The rest play the story.
            if seed <= 80 and mode(screen.state) == "story":
                screen.old_help()
                if guided:
                    screen.press("cancel")
    # Uniform random play essentially never loses at the tuning the game ships
    # with: even picking its moves at random the robot wins every fight it
    # finishes, in the story and on every ladder — the early foes cannot wear
    # it down, and a run ahead on core share is the turn limit's winner. So the
    # "lost" screen is reached deliberately instead: one seed fought badly on
    # purpose — the weakest positive attack every turn, by real inputs through
    # the fight UI — loses inside a few dozen turns, and the modes it genuinely
    # passes through count as reached.
    loser = Screen("lua54", 1)
    for _ in range(70):
        if loser.run("return s.run.phase") != "fight":
            break
        name, at = _weakest(loser)
        assert name is not None, "no positive attack left to lose with"
        loser.open_action(name)
        aim = loser.run("return s.aim")
        loser.press(*(["focus_right" if at > aim else "focus_left"] * abs(at - aim)), "confirm")
        _check(loser, "losing on purpose")
        loser.read_events()
        reached.add(loser.mode)
    reached.add(loser.mode)
    assert loser.mode == "lost", f"deliberately bad play never lost: {loser.mode}"
    assert {
        "title", "story", "howto", "ladders", "talk", "menu", "list", "targets", "events", "salvage",
        "equip", "camp", "fix", "swap", "lost",
    } <= reached
    _check(loser, "a lost fight")
    loser.press("focus_down", "focus_up", "cancel")
    _check(loser, "a lost fight pressed")


# ---- the start of the game ---------------------------------------------------------


def _to_ladders(screen):
    """Presses A through the help until the ladder list is up, from the title as
    from the help itself."""
    if screen.mode in ("title", "sure", "story"):
        screen.old_help()
    for _ in range(10):
        if screen.mode == "ladders":
            return
        screen.press("confirm")
    raise AssertionError(screen.mode)


def test_the_title_shows_the_yard_then_the_menu(runtime_name):
    s = Screen(runtime_name, at="title")
    view = s.view()
    assert view.battle is None
    assert view.backdrop == "title"
    assert view.prompt == "PRESS START"
    assert view.start and not view.home
    bots = list(view.crowd.values())
    assert len(bots) == 3
    assert [bot.x for bot in bots] == [270, 390, 505]
    assert all(bot.y == 270 for bot in bots)
    assert all(len(list(bot.figure.parts.values())) == len(SLOTS) for bot in bots)
    # Nothing but START or A moves off the first page.
    s.press("select", "cancel", "focus_down")
    assert s.run("return s.page") == 1
    s.press("start")
    view = s.view()
    assert list(view.menu["items"].values()) == ["New game", "Continue", "Gallery", "Credits", "Quit Game"]
    assert view.menu.focus == 1
    assert list(view.menu["dim"].values()) == [2]
    assert view.prompt is None
    assert not view.quit


def test_the_menu_wraps_and_skips_the_dim_row():
    s = Screen(at="title")
    s.press("confirm")
    assert s.run("return s.cursor") == 1
    s.press("focus_down")
    assert s.run("return s.cursor") == 3  # Continue is dim: the cursor skips it
    s.press("focus_up")
    assert s.run("return s.cursor") == 1
    s.press("focus_up")
    assert s.run("return s.cursor") == 5  # wraps to Quit Game, the last row
    s.press("focus_up")
    assert s.run("return s.cursor") == 4
    s.press("focus_down", "focus_down")
    assert s.run("return s.cursor") == 1
    # B on the menu page returns to the yard page.
    s.press("cancel")
    assert s.run("return s.page") == 1


def test_quit_game_is_the_last_row_and_raises_quit_with_no_save():
    s = Screen(at="title")
    assert not s.view().quit
    s.press("confirm", "focus_up")
    assert s.run("return s.cursor") == 5
    assert list(s.view().menu["items"].values())[-1] == "Quit Game"
    assert not s.view().quit and s.run("return s.save.run") is None
    s.press("confirm")
    view = s.view()
    assert view.quit is True
    assert s.mode == "title" and s.run("return s.page") == 2
    assert s.run("return s.save.run") is None
    assert not view.save or "run" not in list(view.save.keys())
    # Only the menu page raises it, and the next press lowers it again.
    s.press("cancel")
    assert s.run("return s.page") == 1 and not s.view().quit


def test_quit_game_leaves_a_saved_run_untouched_and_continue_enabled():
    old = Screen()
    text = old.run("return s.save.run")
    assert text
    s = Screen(at="title", saved={"run": text})
    assert s.run("return s.save.run") == text
    s.press("confirm")
    assert s.run("return s.cursor") == 2  # Continue is highlighted by a saved run
    assert list(s.view().menu["dim"].values()) == []
    s.press("focus_up", "focus_up")
    assert s.run("return s.cursor") == 5
    before = dict(s.view().save)
    s.press("confirm")
    view = s.view()
    assert view.quit is True
    assert dict(view.save) == before
    assert s.run("return s.save.run") == text
    assert list(view.menu["dim"].values()) == []
    assert not s.view().home


def test_no_other_title_row_raises_quit():
    for presses in ([], ["focus_down"], ["focus_down", "focus_down"], ["focus_up", "focus_up"]):
        s = Screen(at="title")
        s.press("confirm", *presses)
        s.press("confirm")
        assert not s.view().quit, presses
    s = Screen(at="title")
    s.press("confirm", "focus_up", "focus_up", "confirm")
    assert s.mode == "credits" and not s.view().quit


def test_new_game_plays_the_story_with_no_help_before_it():
    s = Screen(at="title")
    s.press("confirm", "confirm")
    assert s.mode == "story" and s.run("return s.page") == 1
    view = s.view()
    assert view.backdrop == "story_01" and view.battle is None
    assert view.hold and view.start and view.home
    assert view.menu is None and view.prompt is None and view.crowd is None
    assert s.run("return s.run.story.page") == 1
    assert s.run("return s.save.run") is not None
    s.press("home")
    assert s.mode == "title" and s.run("return s.page") == 2
    assert list(s.view().menu["dim"].values()) == []


def test_home_drops_the_run_and_returns_to_the_menu():
    s = Screen()
    assert s.view().home
    s.press("home")
    assert s.mode == "title" and s.run("return s.page") == 2
    assert s.run("return s.run") is None
    # The title itself offers no way home.
    assert not s.view().home


def test_holding_a_plays_on_through_talk_and_fights_only():
    s = Screen(at="title")
    assert not s.view().hold
    s.old_help()
    seen = {}
    for _ in range(400):
        seen[s.mode] = bool(s.view().hold)
        if s.mode in ("salvage", "lost", "cleared", "champion"):
            break
        s.press("confirm")
    assert seen.get("talk") and seen.get("menu") and seen.get("events"), seen
    assert not any(seen.get(mode) for mode in ("ladders", "howto", "salvage", "lost", "cleared"))
    assert not s.view().hold, "the choice after a fight is never held through"


def test_the_credits_page_lists_and_returns():
    s = Screen(at="title")
    s.press("confirm", "focus_up", "focus_up", "confirm")
    assert s.mode == "credits"
    assert s.message == "Chimera Mech Scrap Crawl"
    assert list(s.lines) == ["Designer: Robert Dugger", "Engineers: Claude & Devin",
                             "RFD Game Studio", "Thanks for playing!"]
    s.press("cancel")
    assert s.mode == "title" and s.view().menu.focus == 4
    s.press("confirm")
    assert s.mode == "credits"
    s.press("confirm")
    assert s.mode == "title"


def test_the_crowd_is_rolled_again_each_time_the_yard_opens():
    s = Screen(at="title")
    first = [list(b.figure.parts.values()) for b in s.view().crowd.values()]
    s.press("confirm", "cancel")
    second = [list(b.figure.parts.values()) for b in s.view().crowd.values()]
    assert first != second
    # The same seed deals the same bots.
    other = Screen("lua54", 7, at="title")
    assert first == [list(b.figure.parts.values()) for b in other.view().crowd.values()]


def test_how_to_play_says_how_to_win_and_returns():
    s = Screen(at="title")
    _to_ladders(s)
    s.press("focus_right", "focus_right", "focus_right", "confirm")
    assert s.mode == "howto"
    said = []
    while s.mode == "howto":
        said.append([s.message, *s.lines])
        _check(s, "howto")
        s.press("confirm")
    assert s.mode == "ladders"
    assert said[0] == ["How to win", "1. Break the foe's CHEST.", "2. That opens its CORE.",
                       "3. Hit the CORE. You win!", "A: next   B: back"]
    assert said[-1][-1] == "A: done   B: back"
    assert len(said) == 3


def test_the_ladder_list_shows_three_ladders_and_the_rules_risk():
    s = Screen(at="title")
    _to_ladders(s)
    cells = list(s.view().battle.panel.cells.values())
    assert [c.title for c in cells] == ["Rust Yard", "Cold Storage", "Slag Row", "How to play"]
    assert [c.detail for c in cells[:3]] == ["4 fights, ...", "7 fights, ...", "10 fights, ..."]
    assert s.message == "Checking boss... 0%  A: go"
    assert s.view().battle.theirs.owner == "BOSS Junk Queen"
    s.run("s.before = s.run")
    s.press("tick")
    assert s.message.startswith("Checking boss... ") and s.view().tick
    assert s.tick() < 130
    assert not s.view().tick
    words = {"Low": "Easy", "Moderate": "OK", "High": "Hard", "Deadly": "Tough"}
    cells = list(s.view().battle.panel.cells.values())
    for cell, (zone, rungs) in zip(cells, (("rust_yard", 4), ("cold_storage", 7), ("slag_row", 10))):
        shown = s.run(f"return assess_zone(s.run, '{zone}')")
        assert cell.note == f"{shown.win_percent}%"
        assert cell.detail == f"{rungs} fights, {words[shown.label]}"
    assert s.message == f"Boss: you win {cells[0].note[:-1]} in 100. A: go"
    assert s.run("return s.run == s.before")


def test_only_the_ladder_list_asks_for_time():
    s = Screen(at="title")
    assert not s.view().tick
    _to_ladders(s)
    s.press("select")
    assert not s.view().tick, "looking at a robot"
    s.press("cancel")
    assert s.view().tick
    s.press("confirm")
    assert s.mode == "talk" and not s.view().tick
    s.hear()
    assert s.mode == "menu" and not s.view().tick
    s.press("tick")
    assert s.mode == "menu" and s.run("return s.cursor") == 1


def test_a_ladder_can_be_climbed_before_its_risk_is_known():
    s = Screen(at="title")
    _to_ladders(s)
    s.press("focus_down", "confirm")
    assert s.run("return s.run.ladder.zone_id") == "slag_row"
    assert s.view().battle.theirs.owner == "Kettle 1/10"


def test_brand_parts_are_drawn_as_themselves_and_keep_their_name():
    s = Screen(at="title")
    _to_ladders(s)
    boss = s.view().battle.theirs
    assert any(part.startswith("Quicksilver") for part in boss.figure.parts.values())
    assert "Herald Crest" in boss.figure.names.values()


# ---- the parts gallery ---------------------------------------------------------


KIND = {"head": "HEAD", "chest": "CHEST", "left_arm": "L ARM",
        "right_arm": "R ARM", "left_leg": "L LEG", "right_leg": "R LEG"}


def _gallery_order():
    """The gallery's order: parts grouped by family in first-seen order, each
    family holding its parts in the rules' slot order."""
    data = load_game_files("chimera_scrapyard").data
    slots = {slot: i for i, slot in enumerate(data["part_slots"])}
    families = {}
    for part in data["parts"]:
        families.setdefault(part.get("pool", "scrap"), []).append(part)
    return [part for parts in families.values()
            for part in sorted(parts, key=lambda p: slots[p["slot"]])]


def _found_all(s):
    """Marks every part in the gallery's catalog as found."""
    s.run("for id in pairs(s.by_id) do s.record.discovered[id] = true end")


def _open_gallery(s):
    s.press("confirm", "focus_down", "confirm")
    assert s.mode == "gallery"


def _model_names():
    return [family.capitalize() for family in dict.fromkeys(p.get("pool", "scrap") for p in _gallery_order())]


def test_gallery_opens_a_list_of_models_and_b_returns_to_the_menu(runtime_name):
    s = Screen(runtime_name, at="title")
    _found_all(s)
    _open_gallery(s)
    view = s.view()
    assert view.battle is None and view.focus == 0
    assert list(view.menu["items"].values()) == [f"{n} {6 if n != 'Scrap' else 6}/6" for n in _model_names()]
    assert view.prompt == "Look at a model"
    _check(s, "gallery list")
    s.press("cancel")
    assert s.mode == "title" and s.view().menu.focus == 3
    s.press("focus_up", "confirm")
    assert s.mode == "story"


def test_the_list_counts_found_parts_of_each_whole_figure():
    s = Screen(at="title")
    _open_gallery(s)
    assert list(s.view().menu["items"].values()) == [f"{n} 0/6" for n in _model_names()]
    s.run("s.record.discovered.Trueflame_head = true; s.record.discovered.Trueflame_chest = true")
    assert list(s.view().menu["items"].values())[1] == "Trueflame 2/6"


def test_a_model_shows_its_whole_figure_then_each_part_by_name():
    s = Screen(at="title")
    _found_all(s)
    _open_gallery(s)
    s.press("focus_down", "confirm")  # Trueflame
    view = s.view()
    assert view.title == "Trueflame whole"
    assert list(view.figure.parts.values()) == [f"Trueflame_{k}" for k in
                                                ("head", "chest", "left_arm", "right_arm", "left_leg", "right_leg")]
    assert len(list(view.figure.names.values())) == 6
    assert list(view.actions.values()) == ["Found 6/6", "Pose: Standing"]
    assert (view.page, view.pages) == (1, 7)
    _check(s, "whole")
    wanted = [p for p in _gallery_order() if p.get("pool") == "Trueflame"]
    for i, part in enumerate(wanted, 1):
        s.press("focus_down")
        view = s.view()
        assert list(view.figure.parts.values()) == [part["id"]], part["id"]
        assert list(view.figure.names.values()) == [part["name"]]
        assert view.title == f"Trueflame {KIND[part['slot']]}"
        assert list(view.actions.values()) == [
            f"Health {part['health']} Power {part['power']}",
            f"Fast {part['speed']} Aim {part['accuracy']}",
        ]
        assert view.page == i + 1
        _check(s, f"part {part['id']}")
    s.press("focus_down")  # wraps to the whole figure
    assert s.view().title == "Trueflame whole"
    s.press("focus_up")
    assert s.view().title == "Trueflame R LEG"


def test_a_model_page_hides_what_is_not_found_yet():
    s = Screen(at="title")
    _open_gallery(s)
    s.press("focus_down", "confirm")
    view = s.view()
    assert list(view.figure.parts.values()) == [] and list(view.actions.values())[0] == "Found 0/6"
    s.press("focus_down")
    view = s.view()
    assert list(view.figure.parts.values()) == []
    assert list(view.figure.names.values()) == ["???"]
    assert list(view.actions.values()) == ["Not found yet."]
    assert view.status == "Found 0/30"
    _found_all(s)
    assert s.view().status == "Found 30/30"


def test_left_and_right_step_the_pose_and_b_goes_back_a_level():
    s = Screen(at="title")
    _found_all(s)
    _open_gallery(s)
    s.press("focus_down", "focus_down", "confirm")  # Icevault
    poses = []
    for _ in range(3):
        s.press("focus_right")
        poses.append(s.view().figure.pose)
    assert poses == ["beaten", "triumph", "idle"]
    s.press("focus_left")
    assert s.view().figure.pose == "triumph"
    assert list(s.view().actions.values())[1] == "Pose: Cheering"
    s.press("cancel")
    assert s.mode == "gallery" and s.view().menu.focus == 3
    s.press("cancel")
    assert s.mode == "title" and s.view().menu.focus == 3


# ---- the gallery's story beats: hidden until seen --------------------------------------

BEAT_TITLES = ["The Fall", "Meet Clank", "After Clank", "Meet Zip", "After Zip",
               "Meet the Queen", "The Ending", "The Reveal", "The End"]


def _list_items(s):
    menu = s.view().menu
    return list(menu["items"].values()) if menu is not None else []


def _read_story_to(s, page):
    """New game from the title, then A through the pictures up to `page`."""
    s.press("confirm", "confirm")
    assert s.mode == "story"
    while s.run("return s.page") < page:
        s.press("confirm")
        assert s.mode == "story", "a fight came first"


def test_a_fresh_game_lists_no_story_beats_and_shows_no_picture_of_one():
    s = Screen(at="title")
    _open_gallery(s)
    assert not any("Story" in item for item in _list_items(s))
    # Pressing past the last row only wraps; no beat page can be reached.
    s.press("focus_up", "focus_up", "confirm")
    assert s.run("return s.glevel") == "model"
    assert s.run("return s.record.heard['story.opening']") is None


def test_reading_a_scene_to_its_last_picture_marks_it_seen_and_the_gallery_lists_it():
    s = Screen(at="title")
    _read_story_to(s, 4)
    assert s.run("return s.record.heard['story.opening']") is None  # one picture short
    s.press("confirm")
    assert s.run("return s.record.heard['story.opening']") is True
    assert s.run("return s.record.heard['story.meet_clank']") is None
    s.run("s.mode = 'title'; s.page = 2; s.cursor = 3")
    s.press("confirm")
    assert s.mode == "gallery"
    items = _list_items(s)
    assert items[-1] == "Story beats 1"
    s.press("focus_up", "confirm")  # the last row
    assert s.run("return s.glevel") == "beats"
    assert _list_items(s) == ["The Fall"]
    assert s.view().prompt == "Opening"


def test_a_beat_is_read_with_its_pictures_and_b_goes_back():
    s = Screen(at="title")
    _read_story_to(s, 5)
    s.run("s.mode = 'title'; s.page = 2; s.cursor = 3")
    s.press("confirm", "focus_up", "confirm", "confirm")
    assert s.run("return s.glevel") == "beat"
    seen = [s.view().backdrop]
    for _ in range(4):
        s.press("confirm")
        seen.append(s.view().backdrop)
    assert seen == [f"story_{n:02}" for n in range(1, 6)]
    s.press("focus_left")
    assert s.view().backdrop == "story_04"
    s.press("cancel")
    assert s.run("return s.glevel") == "beats"
    s.press("confirm", "focus_right", "focus_right", "focus_right", "focus_right", "confirm")
    assert s.run("return s.glevel") == "beats"  # A past the last picture is back to the list
    s.press("cancel")
    assert s.run("return s.glevel") == "list" and s.view().menu.focus == 5
    s.press("cancel")
    assert s.mode == "title" and s.view().menu.focus == 3


def test_seen_beats_are_kept_in_the_record_without_a_new_save_version():
    s = Screen(at="title")
    _read_story_to(s, 5)
    record = s.view().save.record
    later = Screen(at="title", saved={"record": record})
    assert later.run("return s.record.heard['story.opening']") is True
    later.press("confirm", "focus_down", "confirm")
    assert _list_items(later)[-1] == "Story beats 1"
    # Still the version the v4 fixture is: seen beats are ids in `heard`.
    assert json.loads(record)["version"] == json.loads((FIXTURES / "record" / "v4.save").read_text())["version"] == 4
    # An old record with no beats loads and lists none.
    old = Screen(at="title", saved={"record": (FIXTURES / "record" / "v4.save").read_text()})
    old.press("confirm", "focus_down", "confirm")
    assert not any("Story" in item for item in _list_items(old))


def test_the_dev_setting_lists_every_beat_in_windows_of_five():
    s = Screen(at="title")
    s.run("SCRAPYARD_DEV = { show_all_beats = true }")
    _open_gallery(s)
    assert _list_items(s)[-1] == f"Story beats {len(BEAT_TITLES)}"
    s.press("focus_up", "confirm")
    assert _list_items(s) == BEAT_TITLES[:5]
    shown = []
    for _ in range(len(BEAT_TITLES)):
        items = _list_items(s)
        assert len(items) <= 5
        shown.append(items[s.view().menu.focus - 1])
        s.press("focus_down")
    assert shown == BEAT_TITLES
    # Without the setting the same record lists none.
    plain = Screen(at="title")
    _open_gallery(plain)
    assert not any("Story" in item for item in _list_items(plain))


def test_looking_at_the_gallery_leaves_a_run_alone():
    runs = []
    for browsed in (False, True):
        s = Screen("lua54", 13, at="title")
        if browsed:
            s.press("confirm", "focus_down", "confirm")  # the Gallery
            s.press("confirm", "focus_down", "focus_right", "focus_down", "cancel", "cancel", "cancel")
            s.press("focus_up")  # back to New game, past the dim row
        else:
            s.press("confirm")
        _to_ladders(s)
        runs.append(s.run("return s.run.seed"))
    assert runs[0] == runs[1]


def test_gallery_opens_from_the_menu_and_b_returns_to_it(runtime_name):
    s = Screen(runtime_name, at="title")
    _found_all(s)
    _open_gallery(s)
    assert s.run("return s.glevel") == "list"
    view = s.view()
    assert view.battle is None and view.focus == 0
    assert view.prompt == "Look at a model"
    assert list(view.menu["items"].values()) == [f"{n} 6/6" for n in _model_names()]
    s.press("cancel")
    assert s.mode == "title" and s.view().menu.focus == 3
    s.press("confirm")
    assert s.mode == "gallery" and s.run("return s.glevel") == "list"
    s.press("confirm")
    assert s.mode == "gallery" and s.run("return s.glevel") == "model"
    s.press("cancel")
    assert s.mode == "gallery" and s.run("return s.glevel") == "list"
    s.press("cancel")
    assert s.mode == "title" and s.view().menu.focus == 3


def test_the_gallery_hides_a_part_not_found_yet():
    s = Screen(at="title")
    _open_gallery(s)
    assert list(s.view().menu["items"].values()) == [f"{n} 0/6" for n in _model_names()]
    s.press("confirm")
    whole_view = s.view()
    assert list(whole_view.figure.parts.values()) == []
    assert list(whole_view.actions.values())[0] == "Found 0/6"
    assert whole_view.status == "Found 0/30"
    s.press("focus_down")
    part_view = s.view()
    assert list(part_view.figure.parts.values()) == []
    assert list(part_view.figure.names.values()) == ["???"]
    assert list(part_view.actions.values()) == ["Not found yet."]
    assert part_view.status == "Found 0/30"
    _found_all(s)
    revealed = s.view()
    assert revealed.status == "Found 30/30"
    assert list(revealed.figure.parts.values()) != []
    assert list(revealed.figure.names.values()) != ["???"]


def test_the_gallery_shows_every_part_once_in_family_and_slot_order():
    s = Screen(at="title")
    _found_all(s)
    _open_gallery(s)
    wanted = _gallery_order()
    assert s.run("return #s.gallery") == len(wanted) == 30
    families = {}
    for part in wanted:
        families.setdefault(part.get("pool", "scrap"), []).append(part)
    seen_ids = []
    for family, parts in families.items():
        s.press("confirm")
        whole = s.view()
        assert whole.title == f"{family.capitalize()} whole"
        assert (whole.page, whole.pages) == (1, len(parts) + 1)
        for i, part in enumerate(parts, 1):
            s.press("focus_down")
            view = s.view()
            assert list(view.figure.parts.values()) == [part["id"]]
            assert list(view.figure.names.values()) == [part["name"]]
            assert view.title == f"{family.capitalize()} {KIND[part['slot']]}"
            assert view.status == "Found 30/30"
            assert view.page == i + 1
            seen_ids.append(part["id"])
        s.press("cancel", "focus_down")
    assert seen_ids == [p["id"] for p in wanted]


def test_left_and_right_wrap_and_up_and_down_jump_families():
    s = Screen(at="title")
    _found_all(s)
    _open_gallery(s)
    names = _model_names()
    assert s.run("return s.gcursor") == 1
    s.press("focus_up")
    assert s.run("return s.gcursor") == len(names)
    for idx in range(1, len(names) + 1):
        s.press("focus_down")
        assert s.run("return s.gcursor") == idx
    s.press("confirm")
    assert s.view().figure.pose == "idle"
    s.press("focus_left")
    assert s.view().figure.pose == "triumph"
    s.press("focus_right")
    assert s.view().figure.pose == "idle"
    pages = s.view().pages
    s.press("focus_up")
    assert s.view().page == pages
    s.press("focus_down")
    assert s.view().page == 1


def test_a_turns_a_page_and_b_returns_to_the_menu_on_gallery():
    s = Screen(at="title")
    _found_all(s)
    _open_gallery(s)
    s.press("confirm")
    assert s.run("return s.glevel") == "model" and s.view().page == 1
    s.press("confirm")
    assert s.view().page == 2
    s.press("cancel")
    assert s.mode == "gallery" and s.run("return s.glevel") == "list"
    s.press("cancel")
    assert s.mode == "title" and s.view().menu.focus == 3
    s.press("confirm")
    assert s.mode == "gallery" and s.run("return s.glevel") == "list"


# ---- pressing A plays on -------------------------------------------------------------


def _press_a(screen, most=4000):
    """Only A, from where the screen is, until a ladder ends one way or the other.
    No press may be refused."""
    seen = []
    # With no run saved, New game would play the story: start a ladder run.
    if screen.mode == "title" and screen.run("return s.save.run") is None:
        screen.old_help()
    for step in range(most):
        screen.press("confirm")
        assert screen.run("return s.refusal") is None, f"press {step} in {screen.mode}: {screen.message}"
        seen.append(screen.mode)
        if screen.mode in ("lost", "cleared", "champion"):
            return seen
    raise AssertionError(f"stuck in {screen.mode}")


def test_pressing_a_clears_a_whole_ladder(runtime_name):
    for seed in range(1, 40):
        screen = Screen(runtime_name, seed=seed, at="title")
        seen = _press_a(screen)
        if screen.mode == "cleared":
            break
    assert screen.mode == "cleared"
    assert {"ladders", "menu", "list", "targets", "events", "salvage", "equip", "camp"} <= set(seen)
    assert screen.run("return s.run.ladder.rung") == 4
    assert screen.run("return s.run.wins") == 4
    assert screen.lines[0] == "You beat Rust Yard!"
    assert screen.lines[1] == "Ladders done: 1 of 3"
    screen.press("confirm")
    assert screen.mode == "ladders"
    assert list(screen.view().battle.panel.cells.values())[0].detail == "4 fights, DONE!"
    # The next ladder to climb is highlighted.
    assert screen.view().battle.panel.focus == 2


def test_a_lost_fight_offers_try_again_first_and_meets_the_same_foes():
    s = Screen()
    first = list(s.view().battle.theirs.figure.names.values())
    s.force_loss()
    panel = s.view().battle.panel
    assert list(panel["items"].values()) == ["Try again", "Ladders", "New robot"]
    assert panel.focus == 1
    assert s.message == "Good try! You got to fight 1."
    fights = s.run("return s.run.fight_no")
    s.press("confirm")
    # The next of the opponent's story beats; the opening is not repeated.
    assert s.hear() == ["I practised being scary all week.", "Do you like it?", "..."]
    assert s.mode == "menu"
    assert list(s.view().battle.theirs.figure.names.values()) == first
    assert s.view().battle.theirs.owner == "Wobble 1/4"
    # The dice go on: the same buttons need not give the same fight.
    assert s.run("return s.run.fight_no") == fights + 1
    assert s.run("return s.run.player.parts.head.health == s.run.player.parts.head.max_health")


def test_try_again_gives_back_the_robot_that_began_the_ladder():
    s = Screen()
    s.win()
    s.press("confirm", "cancel")
    s.run("s.run.player.parts.head.health = 3; s.cursor = 1")
    s.press("confirm")
    s.force_loss()
    s.press("confirm")
    assert s.view().battle.theirs.owner == "Wobble 1/4"
    assert s.run("return s.run.player.parts.head.health == s.run.player.parts.head.max_health")
    assert s.run("return #(s.run.bag.items or {})") == 0


def test_a_loss_can_go_back_to_the_ladders_or_start_a_new_robot():
    s = Screen()
    s.force_loss()
    s.press("focus_right", "confirm")
    assert s.mode == "ladders" and s.run("return s.run.phase") == "idle"
    s.press("confirm")
    s.force_loss()
    s.run("s.cleared.cold_storage = true")
    s.press("focus_left", "confirm")
    assert s.mode == "ladders" and s.run("return s.run.fight_no") == 0
    assert s.run("return s.cleared.cold_storage") is True


def test_pressing_a_after_losses_never_repeats_into_a_dead_end():
    """A player who only presses A, losing and trying again, gets through."""
    lost = 0
    for seed in range(1, 13):
        screen = Screen("lua54", seed, at="title")
        for _ in range(12):
            _press_a(screen)
            if screen.mode in ("cleared", "champion"):
                break
            lost += 1
        # A champion may Continue back into the finished run: that too is a win,
        # and stays where the A presses leave it.
        assert screen.mode in ("cleared", "champion"), f"seed {seed}: {screen.mode}"
    assert lost > 0, "no seed here ever lost"


def test_damage_carries_to_the_next_fight_and_the_core_fills():
    s = Screen()
    s.run("s.run.player.parts.left_leg.health = 7")
    s.win()
    s.press("cancel")
    assert s.mode == "camp"
    s.run("s.run.player.core = 3; s.cursor = 1")
    s.press("confirm")
    assert s.run("return s.run.player.parts.left_leg.health") == 7
    assert s.run("return s.run.player.core == s.run.player.core_max")


# ---- between fights ---------------------------------------------------------------


def _camp(spare=True):
    """A won first fight at the camp, with the offered part kept as a spare."""
    s = Screen()
    s.win()
    if spare:
        s.press("confirm", "cancel")
    else:
        s.press("cancel")
    assert s.mode == "camp"
    return s


def _arrive(s):
    """Comes to the camp again, so that its highlight is chosen afresh."""
    s.run("s.mode = 'salvage'; s.run.salvaged = false")
    s.press("cancel")


def test_with_nothing_to_mend_go_is_highlighted_and_refusals_are_said():
    s = _camp(spare=False)
    assert list(s.view().battle.panel["items"].values()) == ["Go!", "Fix", "Swap"]
    assert s.view().battle.panel.focus == 1
    assert s.view().battle.theirs.owner == "Next: Clank"
    s.press("focus_right", "confirm")
    assert s.message == "No spare parts yet."
    assert s.view().battle.panel.focus == 1


def test_a_badly_hurt_part_highlights_fix_and_the_rules_repair_it():
    s = _camp()
    s.run("s.run.player.parts.head.health = 5")
    _arrive(s)
    assert s.view().battle.panel.focus == 2
    s.press("confirm")
    assert s.mode == "fix"
    spare = s.run("return s.run.bag.items[1].name")
    healed = s.run("return repair(s.run, s.run.bag.items[1].id, 'head').events[1].health")
    assert s.lines[0].startswith("< HEAD ")
    assert s.lines[1] == f"Health 5 to {healed}"
    assert s.lines[2] == f"Uses up: {spare}"
    s.press("confirm")
    assert s.mode == "camp"
    assert s.run("return s.run.player.parts.head.health") == healed
    assert s.run("return #(s.run.bag.items or {})") == 0
    assert s.view().battle.panel.focus == 1


def test_a_broken_part_highlights_swap_and_fits_the_spare():
    s = _camp()
    slot, ident = s.run("return s.run.bag.items[1].slot, s.run.bag.items[1].id")
    s.run(f"s.run.player.parts.{slot}.health = 0")
    _arrive(s)
    assert s.view().battle.panel.focus == 3
    s.press("confirm")
    assert s.mode == "swap"
    assert s.lines[2] == "Yours: broken"
    s.press("confirm")
    assert s.mode == "camp"
    assert s.run(f"return s.run.player.parts.{slot}.id") == ident
    assert s.run(f"return s.run.player.parts.{slot}.health") > 0


def test_fix_and_swap_can_be_left_without_a_change():
    s = _camp()
    s.run("s.run.player.parts.head.health = 5")
    s.run("s.before = s.run")
    for cursor, mode in ((2, "fix"), (3, "swap")):
        s.run(f"s.mode, s.cursor = 'camp', {cursor}")
        s.press("confirm")
        assert s.mode == mode
        _check(s, mode)
        s.press("focus_right", "focus_down", "cancel")
        assert s.mode == "camp"
    assert s.run("return s.run == s.before")


# ---- the end of the ladders ----------------------------------------------------------


def _climb_to_the_end(s):
    for _ in range(20):
        s.win()
        while s.mode in ("salvage", "equip"):
            s.press("cancel")
        assert s.mode == "camp"
        final = s.run("return s.run.ladder.final")
        if final:
            assert list(s.view().battle.panel["items"].values())[0] == "Done!"
        s.run("s.cursor = 1")
        s.press("confirm")
        _check(s, "climb")
        if final:
            s.hear()
            return
    raise AssertionError("no end")


def test_all_three_ladders_cleared_ends_with_the_champion():
    s = Screen()
    for n, rungs in enumerate((4, 7, 10), 1):
        assert s.run("return s.run.ladder.rungs") == rungs
        _climb_to_the_end(s)
        if n < 3:
            assert s.mode == "cleared"
            s.press("confirm", "confirm")
    assert s.mode == "champion"
    assert s.lines[:2] == ["All 3 ladders are done!", "You are the champion!"]
    s.press("confirm")
    assert s.mode == "title"
    s.press("confirm")  # page 2: a saved run means Continue is lit
    s.press("focus_up", "confirm")  # New game asks first: Start over?
    s.press("focus_right", "confirm")  # Yes
    assert s.mode == "story"
    _to_ladders(s)  # a fresh ladder run has nothing cleared
    cells = list(s.view().battle.panel.cells.values())
    assert [c.detail for c in cells[:3]] == ["4 fights, ...", "7 fights, ...", "10 fights, ..."]


def test_a_reload_keeps_the_ladder_being_climbed():
    old = Screen()
    old.win()
    files = load_game_files("chimera_scrapyard")
    table = old.lua.table_from
    # The host carries plain data into a new Lua state; here both share one.
    new = old.screen.new(table(files.data, recursive=True), table(files.ui, recursive=True))
    old.screen.restore(new, old.state)
    assert new.mode == old.mode
    assert old.screen.view(new).battle.message == old.message


# ---- broken parts ---------------------------------------------------------------------


def test_a_move_of_a_broken_part_says_broken_and_is_not_highlighted(s):
    s.run("s.run.player.parts.head.health = 0; s.run.player.parts.right_arm.health = 0")
    s.press("confirm")
    focus = s.view().battle.panel.focus
    chosen = s.run("return list_moves(s.run, 'player')[s.chosen]")
    assert chosen.usable and chosen.source_slot not in ("head", "right_arm")
    assert list(s.view().battle.panel.cells.values())[focus - 1].enabled
    s.run("s.chosen = 1")
    head = list(s.view().battle.panel.cells.values())[0]
    assert (head.enabled, head.note, head.detail) == (False, "", "BROKEN (HEAD)")
    s.press("confirm")
    assert (s.mode, s.message) == ("list", "That part is broken.")


# ---- opponents, their lines and the ladder stories ------------------------------------

# Each rung's name, theme, whether it belongs to the ladder's story, and own lines.
FOES = {
    'rust_yard': [
        ('Wobble', 'scrap', True,
         "I'm new here too. Be nice!", 'Oof. Take a part, I have spares.', 'I won? I WON!'),
        ('Clank', 'scrap', True,
         'CLANK! That means hello.', 'Clank... that means bye.', 'CLANK! That means yay!'),
        ('Zip', 'quicksilver', True,
         'Blink and you miss me!', 'Too slow? Me? No way...', 'Zip! All done!'),
        ('Junk Queen', 'scrap', True,
         'My yard, my rules. Come on!', 'You earned the yard, friend.', 'Come back stronger, friend.'),
    ],
    'cold_storage': [
        ('Shiver', 'ice', True,
         'B-b-brr. Hi there!', "Now I'm c-c-cold AND sad.", 'I warmed up!'),
        ('Snowplow', 'ice', True,
         'Beep beep! Coming through!', 'Stuck again. Push me later.', 'All clear!'),
        ('Skater Sue', 'quicksilver', True,
         'Watch my spin!', 'Wheee... crash.', 'Ten out of ten!'),
        ('Icebox', 'ice', False,
         "Shut the door! It's cold.", 'My door fell off!', 'Chill. Try again.'),
        ('Mitten', 'ice', True,
         'I only punch softly. Mostly.', 'You can keep the mitten.', 'Soft punch wins!'),
        ('Zip', 'quicksilver', False,
         'Me again! Faster now!', "Okay, you're quick too.", 'Still the fastest!'),
        ('Frost Giant', 'ice', True,
         'None climb past me. Try.', 'Warm hands. Go on up.', 'Rest. The cold will keep.'),
    ],
    'slag_row': [
        ('Kettle', 'forge', True,
         "I'm about to boil!", 'Pffft. All out of steam.', 'Tea time!'),
        ('Bellows', 'forge', True,
         'HUFF. PUFF. HELLO.', 'Out... of... puff.', 'HUFF! Hooray!'),
        ('Tongs', 'forge', True,
         'Got any parts? Gimme!', 'You pinched the pincher!', 'Mine now!'),
        ('Skillet', 'forge', False,
         'Hot pan, coming through!', "I'm toast.", 'Sizzle!'),
        ('Zip', 'quicksilver', False,
         'Last race. Ready?', 'You win the race!', 'Zoom zoom!'),
        ('Sparkler', 'forge', False,
         "Ooh, shiny! Let's play!", 'Fizz... pop. Bye!', 'Sparkles for me!'),
        ('Anvil', 'forge', True,
         'I never move. You will.', 'Huh. I moved.', 'Told you.'),
        ('Old Ladle', 'forge', True,
         'Slow down, young one.', "Well. You didn't slow down.", 'Slow wins today.'),
        ('Twin Coals', 'forge', False,
         'We are one bot. Twice!', 'We both give up. Twice!', 'Double win!'),
        ('One-Eye Smith', 'forge', True,
         'One eye is plenty.', 'Well struck. The forge is yours.', 'Back to the fire with you!'),
    ],
}
# Each theme's other names and shared lines.
THEMES = {
    'scrap': {
        'names': ['Sprocket', 'Rattles', 'Hubcap', 'Springy', 'Old Hinge'],
        'hello': ['Fresh from the junk pile!', "Mind the rust. It's mine.", 'I rattle, therefore I am.', 'Dibs on your shiny bits!', 'Squeak! Oil me later.', 'I found a friend! Fight me!'],
        'beaten': ['There goes my best bolt.', 'I was held with tape anyway.', 'Sweep me up gently.', 'Good bonk. Very good bonk.', "I'll rebuild by Tuesday.", 'Keep it. It never fit me.'],
        'wins': ['Scrap wins! Who knew?', 'My tape held!', 'Rattle rattle, hooray!', "Don't cry. Come again!", 'Luck AND rust.', "I'm telling the whole pile."],
    },
    'ice': {
        'names': ['Sleety Pete', 'Frostbite Fran', 'Brrnard', 'Flake', 'Igloo Hugo'],
        'hello': ["Wipe your feet. It's slippy.", 'Brr-ing it on!', 'My nose is an icicle.', 'Cool to meet you.', "I've been waiting. Brr.", "Careful, I'm freshly frozen."],
        'beaten': ["I'm all melty now.", 'That warmed my gears.', 'Slid right into that one.', 'Put me back in the freezer.', "You're hot stuff. Ouch.", 'Snow fair!'],
        'wins': ['Stay frosty, friend.', 'Ice work, me!', 'Chilled you out!', 'Defrost and try again.', 'Cold hands, happy heart.', 'Slippery win!'],
    },
    'forge': {
        'names': ['Poker', 'Ember Ed', 'Clinker', 'Molten Molly', 'Rivet'],
        'hello': ['Hot hot hot! Hello!', 'Mind the sparks!', 'I was hammered into shape.', 'Toasty day for a bonk.', 'Stoke the fire! Fight!', 'I smell clean parts.'],
        'beaten': ['You doused my spark.', 'Bent, not broken. Mostly.', 'Back to the anvil for me.', 'That was a mighty clang.', 'My coals need a nap.', 'Well forged, friend.'],
        'wins': ['Forged in victory!', 'Sizzling!', 'The anvil sings for me.', 'Too hot to handle!', 'Cool off and come back.', "Clang! That's the winner."],
    },
    'quicksilver': {
        'names': ['Dash', 'Parcel', 'Whoosh'],
        'hello': ['Message for you: FIGHT!', 'Done yet? We just started.', 'I ran here. All of here.', 'Fast hello! Bye hello!'],
        'beaten': ['Delivery failed.', 'I tripped on my own speed.', 'Sign here: you won.', 'Slow clap. Very fast.'],
        'wins': ['Express win!', 'Lapped you!', 'First class bonk.', 'Next day: also me.'],
    },
}
# Each ladder's story: (who, line) at each moment.
STORIES = {
    'rust_yard': {
        'start': ('Wobble', 'My golden bolt is gone!'),
        'after': {1: ('Wobble', 'Clank saw it. Ask nicely.'), 2: ('Clank', 'CLANK! Queen took it. CLANK!'), 3: ('Zip', 'She keeps it on her crown.')},
        'before': {4: ('Junk Queen', 'This? It was lying about.')},
        'done': ('Wobble', "My bolt! You're my hero."),
    },
    'cold_storage': {
        'start': ('Shiver', 'I saw a warm light up there.'),
        'after': {2: ('Snowplow', 'I tried to plow to it. Stuck.'), 4: ('Sue', 'The Giant sits right on it.'), 5: ('Mitten', 'He gets cold too, you know.')},
        'before': {7: ('Frost Giant', 'It is the last warm thing.')},
        'done': ('Frost Giant', 'Sit by it. There is room.'),
    },
    'slag_row': {
        'start': ('Kettle', 'The big fire is going out!'),
        'after': {2: ('Bellows', "Huff... can't blow alone."), 4: ('Tongs', 'I took the coal. Sorry!'), 6: ('Anvil', 'The Smith trusts no one.'), 8: ('Old Ladle', 'He is tired, not mean.')},
        'before': {10: ('One-Eye Smith', 'Show me you can tend it.')},
        'done': ('Kettle', 'We all take turns now!'),
    },
}
KINDS = ("hello", "beaten", "wins")


def _pool(zone, rung, kind, who):
    """Every line the opponent of a rung may say, standing there as `who`."""
    name, theme, _, *own = FOES[zone][rung - 1]
    mine = [own[KINDS.index(kind)]] if who == name else []
    return mine + THEMES[theme][kind]


def test_every_name_and_line_fits_its_box():
    assert {zone: len(rows) for zone, rows in FOES.items()} == {
        "rust_yard": 4, "cold_storage": 7, "slag_row": 10}
    lines = [line for rows in FOES.values() for row in rows for line in row[3:]]
    lines += [line for theme in THEMES.values() for kind in KINDS for line in theme[kind]]
    for story in STORIES.values():
        entries = [story["start"], story["done"], *story["after"].values(), *story["before"].values()]
        lines += [line for _, line in entries]
        assert all(len(f"- {who}") <= WIDEST for who, _ in entries)
    assert len(lines) > 100 and all(len(line) <= 36 for line in lines)
    for rows in FOES.values():
        for rung, (name, theme, keep, *_) in enumerate(rows, 1):
            for who in [name] if keep else [name, *THEMES[theme]["names"]]:
                assert len(f"{who} {rung}/{len(rows)}") <= 19, who
        assert len(f"BOSS {rows[-1][0]}") <= 19


def _roster(s, zone):
    names = []
    s.run(f"s.run.ladder = nil")
    for rung in range(1, len(FOES[zone]) + 1):
        s.run(f"""s.run.ladder = {{ zone_id = '{zone}', rung = {rung}, rungs = {len(FOES[zone])} }}
                 s.mode = 'menu'""")
        names.append(s.view().battle.theirs.owner.rsplit(" ", 1)[0])
    return names


def test_story_characters_keep_their_rungs_and_others_vary_by_run():
    seen = {}
    for seed in range(1, 41):
        s = Screen("lua54", seed)
        for zone, rows in FOES.items():
            names = _roster(s, zone)
            assert len(set(names)) == len(names), names
            assert names == _roster(s, zone), "the same all run"
            for rung, (name, (own, theme, keep, *_)) in enumerate(zip(names, rows), 1):
                if keep:
                    assert name == own
                else:
                    assert name in [own, *THEMES[theme]["names"]]
                seen.setdefault((zone, rung), set()).add(name)
    for (zone, rung), names in seen.items():
        assert (len(names) == 1) == FOES[zone][rung - 1][2], (zone, rung, names)


@pytest.mark.parametrize("pick, zone", list(enumerate(["rust_yard", "cold_storage", "slag_row"], 1)))
@pytest.mark.parametrize("seed", [3, 11])
def test_each_ladder_tells_its_story_once_and_its_opponents_speak(pick, zone, seed):
    s = Screen("lua54", seed, at="title", talk_file=False)
    _to_ladders(s)
    s.run(f"s.pick = {pick}")
    s.press("confirm")
    story, rows = STORIES[zone], FOES[zone]
    last = {}

    def pooled(rung, kind, who, line):
        assert line in _pool(zone, rung, kind, who), (rung, kind, who, line)
        assert line != last.get(kind), "the same line twice in a row"
        last[kind] = line

    def opening(rung, first):
        owner = s.view().battle.theirs.owner
        who = owner.rsplit(" ", 1)[0]
        assert owner == f"{who} {rung}/{len(rows)}"
        heard = []
        while s.mode == "talk":
            heard.append((s.message, s.speaker, list(s.lines)))
            _check(s, f"{zone} {rung} talk")
            # One press each.
            s.press("confirm")
        assert s.mode == "card"
        s.press("confirm")
        expected = []
        if first and rung == 1:
            expected.append(story["start"])
        if first and rung in story["before"]:
            expected.append(story["before"][rung])
        assert [(speaker, line) for line, speaker, _ in heard[:-1]] == [
            (w, line) for w, line in expected]
        assert heard[-1][1:] == (who, [heard[-1][0], "", "Press A"])
        pooled(rung, "hello", who, heard[-1][0])
        return who

    def finish(rung):
        heard = []
        while s.mode in ("menu", "list", "targets", "events"):
            s.press("confirm")
            if s.mode == "events":
                heard.append(s.message)
                _check(s, f"{zone} {rung} end")
        return heard

    for rung in range(1, len(rows) + 1):
        who = opening(rung, first=True)
        if rung == 1:
            s.run("s.run.player.core = 1; s.run.foe.core = 9999; s.run.foe.core_max = 9999")
            heard = []
            while s.mode != "lost":
                s.press("confirm")
                heard.append(s.message)
            pooled(rung, "wins", who, [h for h in heard if h in _pool(zone, rung, "wins", who)][-1])
            s.press("confirm")
            who = opening(rung, first=False)
        s.run("s.run.foe.core = 1; s.run.player.core = 9999; s.run.player.core_max = 9999")
        s.run("for _, p in pairs(s.run.player.parts) do p.health = p.max_health end")
        heard = finish(rung)
        if rung in story["after"]:
            assert heard[-1] == story["after"][rung][1]
            heard = heard[:-1]
        pooled(rung, "beaten", who, heard[-1])
        while s.mode in ("salvage", "equip"):
            s.press("cancel")
        s.run("s.cursor = 1")
        s.press("confirm")
    assert (s.message, s.speaker) == (story["done"][1], story["done"][0])
    _check(s, f"{zone} done")
    s.press("confirm")
    assert s.mode == "cleared"
    # Climbed again in the same game, the story says nothing twice.
    s.run(f"s.mode, s.pick = 'ladders', {pick}")
    s.press("confirm")
    opening(1, first=False)


# ---- the save ---------------------------------------------------------------------


def _facts(s):
    """The stand a resumed run must still have."""
    return s.run(
        """local ladder = s.run and s.run.ladder
        return s.run and s.run.phase or '-',
          s.run and s.run.seed or -1,
          s.run and s.run.fight_no or -1,
          s.run and s.run.player.core or -1,
          s.run and s.run.foe and s.run.foe.core or -1,
          ladder and (ladder.zone_id .. '/' .. ladder.rung) or '-',
          (function()
            local n = 0
            for _ in pairs(s.cleared) do n = n + 1 end
            return n
          end)()"""
    )


def _found(s):
    """How many of the book's parts the record knows."""
    return s.run(
        """local n = 0
        for id in pairs(s.record.discovered) do
          if s.by_id[id] then n = n + 1 end
        end
        return n"""
    )


def _continued(s):
    """A new screen given the texts the host would have written, PRESS START and
    Continue already pressed."""
    saved = {
        "run": s.run("return s.save.run"),
        "record": s.run("return s.save.record"),
    }
    again = Screen(seed=99, at="title", saved=saved)
    again.press("confirm", "confirm")
    return again


def test_quit_asks_once_and_b_returns_to_the_fight_menu(s):
    s.press("focus_right", "focus_right", "focus_right", "confirm")
    assert s.mode == "quit"
    assert s.message == "Save and quit?"
    assert list(s.view().battle.panel["items"].values()) == ["A: yes   B: no"]
    assert s.run("return s.run.phase") == "fight"
    s.press("cancel")
    assert s.mode == "menu"
    assert s.run("return s.cursor") == 4
    assert s.run("return s.run.phase") == "fight"


def test_quit_saves_the_fight_and_continue_takes_it_up(s):
    s.run("s.run.player.core = 77")  # after the last input: packed only by quitting
    facts = _facts(s)
    before = s.run("return s.save.run")
    s.press("focus_right", "focus_right", "focus_right", "confirm", "confirm")
    assert s.mode == "title" and s.run("return s.page") == 2
    assert s.run("return s.run") is None
    assert s.view().menu.focus == 2
    assert list(s.view().menu["dim"].values()) == []
    assert s.run("return s.save.run") is not None
    assert s.run("return s.save.run") != before
    again = _continued(s)
    assert again.mode == "menu"
    assert _facts(again) == facts
    assert again.run("return s.run.player.core") == 77


def test_continue_lights_up_only_when_a_run_is_saved():
    s = Screen(at="title")
    s.press("confirm")
    assert list(s.view().menu["dim"].values()) == [2]
    _to_ladders(s)  # a run began and the save holds it
    assert s.run("return s.save.run") is not None
    s.press("home")
    assert s.view().menu.focus == 2
    assert list(s.view().menu["dim"].values()) == []


def test_continue_at_the_ladder_list_opens_the_ladders():
    s = Screen(at="title")
    _to_ladders(s)  # a fresh run, no ladder climbed yet
    facts = _facts(s)
    again = _continued(s)
    assert _facts(again) == facts and again.mode == "ladders"


def test_continue_takes_a_run_up_where_it_stood():
    s = Screen()  # mid-fight in the first fight of Rust Yard
    facts = _facts(s)
    owner = s.view().battle.theirs.owner
    again = _continued(s)
    assert _facts(again) == facts
    assert again.mode == "menu" and again.view().battle.theirs.owner == owner


def test_quitting_at_a_rest_loses_nothing():
    s = _camp()  # the first fight won, sitting at the camp
    facts = _facts(s)
    again = _continued(s)
    assert _facts(again) == facts and again.mode == "camp"


def test_a_loss_and_the_ladders_cleared_are_saved():
    s = Screen()
    s.force_loss()
    facts = _facts(s)
    again = _continued(s)
    assert _facts(again) == facts and again.mode == "lost"
    again.press("confirm")  # Try again carries the run on
    again.hear()
    assert again.mode == "menu"
    cleared = Screen()
    _climb_to_the_end(cleared)
    facts = _facts(cleared)
    resumed = _continued(cleared)
    # The run is between fights once more; the cleared mark is kept.
    assert _facts(resumed) == facts and resumed.mode in ("salvage", "camp")
    assert resumed.run("return s.cleared.rust_yard") is True


def test_new_game_asks_once_before_a_saved_run_is_written_over():
    s = Screen()
    s.press("home")  # the run is dropped; the save still stands
    assert s.view().menu.focus == 2
    s.press("focus_up", "confirm")  # New game
    assert s.mode == "sure"
    assert list(s.view().menu["items"].values()) == ["No, go back", "Yes"]
    assert s.view().menu.focus == 1  # No first: a slip keeps the run
    s.press("confirm")
    assert s.mode == "title" and s.view().menu.focus == 2
    s.press("confirm")  # Continue: the run comes back
    assert s.run("return s.run ~= nil")
    s.press("home")
    saved = s.run("return s.save.run")
    s.press("focus_up", "confirm")  # New game -> Start over?
    s.press("focus_right", "confirm")  # Yes
    assert s.mode == "story" and s.run("return s.page") == 1
    assert s.run("return s.save.run") != saved
    s.press("confirm", "confirm")
    s.press("home")
    assert s.view().menu.focus == 2
    s.press("confirm")
    assert s.mode == "story" and s.run("return s.page") == 3


BAD_SAVES = [
    "",
    "not a save at all",
    '{"magic":"rfdsave"}',
    '{"magic":"rfdsave","version":1,"check":0,"payload":"{}"}',
]


@pytest.mark.parametrize("text", BAD_SAVES, ids=["empty", "junk", "hollow", "tampered"])
def test_a_damaged_save_is_said_and_never_replaced_unasked(text):
    s = Screen(at="title", saved={"run": text})
    assert s.run("return s.broken.run") is True
    s.press("confirm")
    assert list(s.view().menu["dim"].values()) == [2]  # Continue stays dim
    assert s.view().prompt == "Saved game is broken."
    _to_ladders(s)  # a fresh run starts regardless
    assert s.run("return s.save.run") is not None  # now there is one to write


def test_a_damaged_save_is_replaced_once_the_player_plays():
    s = Screen(at="title", saved={"run": "nonsense"})
    _to_ladders(s)  # New game, the help, the ladder list: a run now stands
    assert s.mode == "ladders"
    assert s.run("return s.broken.run") is None
    assert s.run("return s.save.run") is not None
    s.press("home")
    assert s.view().prompt == "The broken save will be replaced."


def _crafted(screen, change):
    """The screen's own run save with `change` applied inside its envelope: a
    file that reads well and passes the shape check but cannot be played."""
    return screen.run(
        f"""local env = Framework.json.decode(SCRAPYARD_SAVE.pack_run(s))
        local state = Framework.json.decode(env.payload)
        {change}
        env.payload = Framework.json.encode(state)
        env.check = Framework.save.checksum(env.payload)
        return Framework.json.encode(env)"""
    )


@pytest.mark.parametrize(
    "change",
    [
        "state.run.player.parts = {}",
        "state.run.foe.parts = {}",
        "state.run.ladder = nil",
        "state.run.player.status = nil",
    ],
    ids=["no_parts", "foe_no_parts", "no_ladder", "no_status"],
)
def test_a_save_that_reads_but_cannot_play_is_broken(change):
    real = Screen()  # mid-fight: foe, ladder, bag and skills are all in the save
    text = _crafted(real, change)
    # The checksum and the shape check pass; only playing it fails.
    assert real.run(f"return (SCRAPYARD_SAVE.unpack_run([==[{text}]==]))") is True
    s = Screen(at="title", saved={"run": text})
    assert s.run("return s.broken.run") is True
    s.press("confirm")
    assert list(s.view().menu["dim"].values()) == [2]  # Continue stays dim
    assert s.view().prompt == "Saved game is broken."
    _to_ladders(s)  # a fresh run still starts
    assert s.run("return s.save.run") is not None


def test_a_newer_save_is_left_alone_and_continue_stays_dim():
    old = Screen()
    text = old.run(
        """return Framework.save.pack(2, {
          run = s.run, entry = s.entry, cleared = s.cleared,
          said = s.said, last = s.last })"""
    )
    s = Screen(at="title", saved={"run": text})
    assert s.run("return s.newer") is True
    s.press("confirm")
    assert list(s.view().menu["dim"].values()) == [2]
    assert s.view().prompt == "This save is from a newer game."
    _to_ladders(s)  # a fresh run is started and kept
    assert s.run("return s.save.run") is None  # the newer file is never offered back


def test_the_record_survives_a_new_game():
    s = Screen()  # a run in play: robot and foe are already in the book
    found = _found(s)
    assert found > 0
    record = s.run("return s.save.record")
    again = Screen(at="title", saved={"record": record})
    assert _found(again) == found
    again.old_help()
    assert again.mode == "howto"
    again.press("cancel")  # past it to the ladders
    assert again.mode == "ladders"
    assert _found(again) >= found  # the book only grows
    again.press("home")  # drop the run
    again.press("focus_down", "confirm")  # Gallery
    again.press("confirm", "focus_down")  # the first model's first part
    assert again.view().status == f"Found {_found(again)}/30"


def test_a_newer_record_is_kept_and_a_run_still_saves():
    older = Screen(at="title")
    text = older.run("return Framework.save.pack(99, SCRAPYARD_SAVE.new_record())")
    s = Screen(at="title", saved={"record": text})
    assert s.run("return s.record_newer") is True
    _to_ladders(s)
    assert s.run("return s.save.run") is not None
    assert s.run("return s.save.record") is None  # newer: never offered back


# The SHA-256 of every frozen sample: a byte changed in them is a format break.
FROZEN = {
    "run": {"v1": "ffc0fc8561f6ac1effdaadb63dfcf26a0d79f6d0b8b9f9070ca7b88b480c22d7"},
    "record": {
        "v1": "13625e85567344068998309389566078f25e7938da46695c2a316874f935291d",
        "v2": "5bfea7d2b97a38934eade740e617e225dd262fed12a4730181738223f3505280",
        "v3": "60793207b27c8fa6dcb8fe9343cfc043869275f2ffc36b64b134bf3318872d9c",
        "v4": "cd236ee87a7763186a11f15ff0e59d5c41879da9a9d6976acc49a32557a9f488",
    },
}


def test_the_frozen_samples_read_and_walk_to_the_current_version():
    s = Screen(at="title")
    for kind in ("run", "record"):
        folder = FIXTURES / kind
        assert folder.is_dir(), kind
        for sample in sorted(folder.glob("*.save")):
            text = sample.read_text(encoding="utf-8")
            digest = hashlib.sha256(text.encode("utf-8")).hexdigest()
            assert digest == FROZEN[kind][sample.stem], sample.name
            env = s.run(f"return Framework.json.decode([==[{text}]==])")
            assert env["version"] == int(sample.stem[1:])
            assert s.run(f"return (SCRAPYARD_SAVE.unpack_{kind}([==[{text}]==]))") is True


# ---- menus that show there is more (design section 5) -------------------------------


def _move_cells(s):
    """The moves grid's cell titles, in the order shown."""
    return [c.title for c in s.view().battle.panel.cells.values()]


def test_a_paged_grid_counts_its_pages_and_lights_only_the_way_a_page_lies(s):
    count = s.run("return #list_moves(s.run, 'player')")
    assert count > 4, "the moves list needs a second page"
    pages = (count - 1) // 4 + 1
    s.run("s.mode, s.list, s.chosen = 'list', 'moves', 1")
    panel = s.view().battle.panel
    assert (panel.page, panel.pages) == (1, pages)
    assert panel.can_left is False and panel.can_right is True
    s.run(f"s.chosen = {count}")
    panel = s.view().battle.panel
    assert panel.page == pages and panel.can_left is True and panel.can_right is False


def test_moving_past_a_grids_side_turns_the_page_and_back(s):
    s.run("s.mode, s.list, s.chosen = 'list', 'moves', 4")
    first = _move_cells(s)
    s.press("focus_right")
    assert s.run("return s.chosen") == 5
    panel = s.view().battle.panel
    assert panel.page == 2 and panel.focus == 1 and _move_cells(s) != first
    s.press("focus_left")
    panel = s.view().battle.panel
    assert panel.page == 1 and _move_cells(s) == first
    # Nothing lies past the last cell: no arrow, and the cursor stays put.
    count = s.run("return #list_moves(s.run, 'player')")
    s.run(f"s.chosen = {count}")
    s.press("focus_right")
    assert s.run("return s.chosen") == count
    assert s.view().battle.panel.can_right is False


def test_a_single_page_view_shows_no_arrows_and_no_count(s):
    s.run("s.mode, s.list, s.chosen = 'list', 'skills', 1")
    assert s.run("return #list_skills(s.run)") <= 4, "the skills fit one page"
    panel = s.view().battle.panel
    assert panel.page is None and panel.pages is None
    assert panel.can_left is None and panel.can_right is None
    # The equip choice is two cells of one page: no arrows either.
    s.run("s.run.phase = 'won'; s.mode, s.pick = 'salvage', 2")
    s.press("confirm")
    assert s.mode == "equip"
    panel = s.view().battle.panel
    assert panel.can_left is None and panel.can_right is None
    assert panel.can_up is None and panel.can_down is None
    assert panel.page is None
    # Nor a row of buttons.
    s.run("s.mode, s.cursor = 'camp', 1")
    assert s.view().battle.panel.can_left is None


def test_a_long_list_shows_arrows_above_and_below_and_moves_a_row(s):
    s.open_action("Rake")
    panel = s.view().battle.panel
    assert panel.kind == "lines"
    assert panel.can_up is True and panel.can_down is True
    first = s.lines[0]
    s.press("focus_down")
    assert s.lines[0] != first
    s.press("focus_up")
    assert s.lines[0] == first


def test_a_list_of_one_row_lights_no_arrow():
    s = _camp()  # one spare in the bag, the swap list a single row
    s.run("s.mode, s.spare = 'swap', 1")
    panel = s.view().battle.panel
    assert panel.can_up is False and panel.can_down is False


def test_the_salvage_list_marks_more_parts_lying_either_way(s):
    s.run("s.run.phase = 'won'; s.run.foe.parts.head.health = 0; s.mode, s.pick = 'salvage', 1")
    assert s.run("return #fight_status(s.run).salvageable") > 1
    panel = s.view().battle.panel
    assert panel.can_up is True and panel.can_down is True


def test_fix_marks_each_of_its_lists_on_its_own_axis():
    s = _camp()  # one spare in the bag
    s.run(
        "for _, p in pairs(s.run.player.parts) do p.health = p.max_health end;"
        " s.run.player.parts.head.health = 5; s.mode, s.hurt, s.spend = 'fix', 1, 1"
    )
    panel = s.view().battle.panel
    assert panel.can_left is False and panel.can_right is False  # one hurt part
    assert panel.can_up is False and panel.can_down is False  # one spare
    s.run(
        "s.run.player.parts.chest.health = 5;"
        " s.run.bag.items[2] = { id = 'other_spare', name = 'Other', slot = 'chest',"
        "   health = 9999, max_health = 9999 }"
    )
    panel = s.view().battle.panel
    assert panel.can_left is True and panel.can_right is True
    assert panel.can_up is True and panel.can_down is True


def test_the_help_pages_count_and_point_sideways(runtime_name):
    s = Screen(runtime_name, at="title")
    s.old_help()
    assert s.mode == "howto"
    panel = s.view().battle.panel
    assert (panel.page, panel.pages) == (1, 3)
    assert panel.can_left is False and panel.can_right is True
    # The pages are sideways only: no rows lie above or below.
    assert panel.can_up is None and panel.can_down is None
    s.press("focus_right")
    panel = s.view().battle.panel
    assert panel.page == 2 and panel.can_left is True and panel.can_right is True
    s.press("focus_right")
    panel = s.view().battle.panel
    assert panel.page == 3 and panel.can_left is True and panel.can_right is False
    s.press("focus_right")
    assert s.run("return s.page") == 3
    # Up and down do nothing on a sideways-paged view.
    s.press("focus_up", "focus_down")
    assert s.run("return s.page") == 3


def test_the_gallery_counts_its_pages_and_shows_arrows(runtime_name):
    s = Screen(runtime_name, at="title")
    _open_gallery(s)
    s.press("confirm")
    assert s.mode == "gallery"
    view = s.view()
    assert (view.page, view.pages) == (1, 13)
    assert view.can_left and view.can_right
    assert view.can_up and view.can_down
    s.press("focus_down")
    assert s.view().page == 2
    s.press("cancel", "focus_down", "confirm")
    view = s.view()
    assert (view.page, view.pages) == (1, 7)
    assert view.can_left and view.can_right and view.can_up and view.can_down


def test_speech_marks_a_next_page_with_a_down_arrow(runtime_name):
    s = Screen(runtime_name, at="title")
    s.old_help()
    for _ in range(10):
        if s.mode == "talk":
            break
        s.press("confirm")
    assert s.mode == "talk"
    pages = s.run("return #s.talk")
    assert pages > 1
    for _ in range(pages - 1):
        assert s.view().battle.panel.can_down is True
        # The arrow's own direction goes on to the next page.
        s.press("focus_down")
        assert s.mode == "talk"
    assert s.view().battle.panel.can_down is False
    s.press("confirm")  # the last page goes on to the card
    assert s.mode == "card"
    s.press("confirm")
    assert s.mode == "menu"


def test_a_turn_read_out_marks_each_next_page(s):
    s.run(
        """local real = take_turn
        take_turn = function(run) take_turn = real; return { state = run, events = {
          { type = 'miss', side = 'player' },
          { type = 'miss', side = 'foe' } } } end"""
    )
    s.open_action("Rake")
    s.press("confirm")
    assert s.mode == "events"
    assert s.view().battle.panel.can_down is True
    s.press("focus_down")
    assert s.view().battle.panel.can_down is False
    s.press("confirm")
    assert s.mode == "menu"


def _event_scene(s, row):
    """The events mode with `row` first in a two-line queue, the picture valid."""
    s.run(
        f"""s.mode, s.at = 'events', 1
        s.queue = {{ {row}, {{ line = 'Later.', event = {{ type = 'miss', side = 'foe' }} }} }}
        s.shown = {{ player = status(s.run, 'player'), foe = status(s.run, 'foe') }}"""
    )


def test_all_readable_event_text_is_below_press_a_in_the_lower_panel(s):
    press = "Press A  (1 of 2)"
    cases = [
        (
            "{ line = 'You miss.', event = { type = 'miss', side = 'player' } }",
            None,
            [press, "You miss."],
        ),
        (
            "{ who = 'Handler', line = 'Read this.', event = { type = 'miss', side = 'player' } }",
            "Handler",
            [press, "Read this."],
        ),
        (
            """{ who = 'Handler', lines = { 'One.', 'Two.', 'Three.' },
                 event = { type = 'miss', side = 'player' } }""",
            "Handler",
            [press, "One.", "Two.", "Three."],
        ),
    ]
    for row, speaker, expected in cases:
        _event_scene(s, row)
        battle = s.view().battle
        assert battle.message == ""
        assert s.speaker == speaker
        assert list(battle.panel["items"].values()) == expected


# ---- speech from the talk file --------------------------------------------------------


def _opening(s):
    """Every page said as a fight opens: speaker and lines."""
    told = []
    while s.mode == "talk":
        panel = s.lines
        assert len(panel) == PANEL_LINES and panel[-1] == "Press A", panel
        _check(s, "speech")
        told.append((s.speaker, [line for line in panel[:-1] if line]))
        s.press("confirm")
    return told


def _first_fight(**kwargs):
    s = Screen("lua54", at="title", **kwargs)
    _to_ladders(s)
    s.press("confirm")
    return s


def test_the_first_fight_tells_the_waking_words_then_the_meeting():
    assert _opening(_first_fight()) == [
        ("Handler", ["Easy now. I have the remote."]),
        ("Handler", ["You walk. I steer.", "I think that is how we did it."]),
        ("Wobble", ["BOO. I am the Scary One.", "...Have you seen a gold bolt?"]),
        ("Handler", ["Not yet. Is it yours?"]),
        ("Wobble", ["It was. Before I was this."]),
    ]


def test_what_was_heard_is_kept_in_the_record_for_the_next_game():
    s = _first_fight()
    _opening(s)
    record = s.view().save.record
    later = _first_fight(saved={"record": record})
    assert later.run("return s.record.heard['handler.wake'] and s.record.heard['wobble.meet']")
    # No waking words again: the next thing is the next beat.
    assert [speaker for speaker, _ in _opening(later)] == ["Wobble", "Handler", "Wobble"]
    assert later.run("return s.record.heard['wobble.trust']") is True


def test_a_covered_ladder_says_none_of_the_screens_story_or_hellos():
    s = Screen("lua54")
    story = STORIES["rust_yard"]
    old = {line for _, line in (
        story["start"], story["done"], *story["after"].values(), *story["before"].values())}
    for rung, (name, *_rest) in enumerate(FOES["rust_yard"], 1):
        for kind in ("hello", "beaten", "wins"):
            old.add(_pool("rust_yard", rung, kind, name)[0])
    told = []
    for _ in range(1500):
        if s.mode == "cleared":
            break
        if s.speaker:
            told.append((s.speaker, s.message))
        if s.mode == "menu":
            s.run("s.run.foe.core = 1; s.run.player.core = 9999; s.run.player.core_max = 9999")
        s.press("confirm")
    assert s.mode == "cleared"
    assert old.isdisjoint(line for _, line in told), told
    # The chapter ends with the Queen's question and then what the Handler finds.
    assert [line for _, line in told][-5:] == [
        "Little walker, who steers you?", "I do. I have the remote.",
        "I see no one beside you.", "Look at your hand.", "I can't see it."]


def test_a_remark_is_told_after_the_turn_and_not_again_at_once(s):
    broke = "{ { type = 'part_destroyed', side = 'player', slot = 'left_arm' } }"
    first = s.tell(broke)
    s.press("confirm")
    assert len(first) > 1
    assert len(s.tell(broke)) == 1


def test_a_rival_who_won_is_remembered_for_the_rematch(s):
    s.force_loss()
    assert s.run("return s.said['lost Wobble']") is True


def test_the_camp_keeps_its_helpful_button_after_a_parting_word(s):
    s.run("s.run.phase = 'won'; s.mode, s.pick = 'salvage', 2")
    s.press("confirm")
    # A spare for a broken part, so the camp should point at Swap.
    s.run("s.run.player.parts.head.health = 0"
          " s.run.bag.items[#s.run.bag.items + 1] = s.run.foe.parts.head; s.choice = 1")
    s.press("confirm")
    assert s.mode == "talk"
    s.hear()
    assert (s.mode, s.view().battle.panel.focus) == ("camp", 3)


def test_a_reload_keeps_what_was_heard_bound_to_the_record():
    old = _first_fight()
    files = load_game_files("chimera_scrapyard")
    table = old.lua.table_from
    new = old.screen.new(table(files.data, recursive=True), table(files.ui, recursive=True))
    old.screen.restore(new, old.state)
    assert old.lua.eval("function(s) return s.speech.heard == s.record.heard end")(new)


def test_the_same_move_is_remarked_on_once_in_a_fight(s):
    said = []
    for turn in range(1, 31):
        s.run(f"s.run.turn_no = {turn}")
        said += s.tell("{ { type = 'miss', side = 'player' } }")
        assert s.mode == "menu"
    assert said.count("Same move again.") == 1
    assert s.run("return s.said.remarks['handler.same_move.1']") is True
    # It goes with the saved run, so going on does not say it again.
    later = Screen("lua54", at="title", saved=dict(s.view().save))
    later.press("confirm", "confirm")
    assert later.run("return s.said.remarks['handler.same_move.1']") is True
    # The next fight starts afresh.
    s.run("s.run.phase = 'won'; s.mode, s.cursor = 'camp', 1")
    s.press("confirm")
    assert s.run("return s.said.remarks") is None


def _wobble_a_third_time(s):
    """Wobble's two meetings heard, and the first ladder climbed afresh."""
    s.run("s.record.heard['wobble.meet'] = true; s.record.heard['wobble.trust'] = true")
    s.run("s.pick = 1")
    s.press("confirm")
    assert s.view().battle.theirs.owner == "Wobble 1/4"
    said = [line for _, lines in _opening(s) for line in lines]
    assert said, "Wobble says something"
    return said


def test_an_untouched_robot_is_not_told_it_wears_the_rivals_arm():
    s = Screen("lua54", at="title")
    _to_ladders(s)
    s.run("for _, p in pairs(rung_foe(s.run, 'rust_yard', 1).parts) do"
          " if p.slot == 'left_arm' or p.slot == 'right_arm' then"
          " s.run.player.parts[p.slot] = p end end")
    assert "That was my arm." not in _wobble_a_third_time(s)


@pytest.mark.parametrize("slot, told", [("left_arm", True), ("right_arm", True), ("head", False)])
def test_only_an_arm_taken_from_the_rival_and_worn_is_theirs(slot, told):
    s = Screen("lua54")
    s.run("s.run.phase = 'won'; s.mode, s.pick = 'salvage', 1")
    at = s.run(f"for i, slot in ipairs(fight_status(s.run).salvageable) do"
               f" if slot == '{slot}' then return i end end")
    s.run(f"s.pick = {at}")
    s.press("confirm")
    assert s.run("return s.offer ~= nil")
    s.run("s.choice = 1")
    s.press("confirm")
    s.hear()
    assert s.run(f"return s.run.player.parts.{slot}.taken_from") == "Wobble"
    s.run("s.run.phase, s.run.ladder = 'idle', nil; s.mode, s.jobs = 'ladders', {}")
    assert ("That was my arm." in _wobble_a_third_time(s)) is told


def test_a_win_tells_no_hint_of_a_lost_thing():
    s = Screen("lua54")
    s.run("s.record.heard['handler.first_win'] = true")
    s.run("s.run.foe.core = 1; s.run.player.core = 999; s.run.player.core_max = 999")
    said = []
    for _ in range(200):
        if s.mode == "salvage":
            break
        s.press("confirm")
        if s.mode == "events" and s.speaker:
            said.append(s.message)
    assert s.mode == "salvage"
    assert "Clank's clapper fell at night." not in said, said
    assert not s.run("return s.record.heard['hint.clank']")


# ---- battle view 4: the card, the wide shot, the impact and the foreground ---------


USED = REPO / "hosts" / "miyoo" / "sprites" / "battle" / "used.json"


def _data():
    """The battle view block of ui.yaml as the game ships it."""
    return load_game_files("chimera_scrapyard").ui["battle_view"]


def _to_the_card(runtime_name="lua54", seed=7):
    """A fight just begun, past what is said as it opens, on its card."""
    s = Screen(runtime_name, seed=seed, at="title")
    s.old_help()
    s.press("confirm", "confirm", "confirm", "confirm")
    s.hear(card=False)
    return s


def _pose(side):
    return side.figure.pose


def _stub_turn(s, events):
    """Rigs the next turn to tell `events` (a Lua list) and presses into it."""
    s.run(
        f"""local real = take_turn
        take_turn = function(run) take_turn = real; return {{ state = run, events = {events} }} end"""
    )
    s.open_action("Rake")
    s.press("confirm")


def _told(s, events):
    """Every view of a turn made of `events`, one for each press."""
    _stub_turn(s, events)
    seen = []
    while s.mode == "events":
        seen.append(s.view().battle)
        s.press("confirm")
    return seen


def _own_stances(s):
    """Gives every stance its own name, so a view says which one it came from."""
    s.run(
        """for key, value in pairs(s.bv.stances) do
          if key == 'move' then
            for slot in pairs(value) do value[slot] = 'move_' .. slot end
          else
            s.bv.stances[key] = key
          end
        end"""
    )


def test_a_fight_opens_on_the_comparison_card(runtime_name):
    s = _to_the_card(runtime_name)
    assert s.mode == "card"
    battle = s.view().battle
    assert battle.shot == "card"
    assert battle.card.title == _data()["card_title"]
    assert battle.panel.kind == "buttons"
    assert list(battle.panel["items"].values()) == ["Fight", "Inspect"]
    assert battle.panel.focus == 1
    assert battle.foreground is None and battle.impact is None
    # Both stand in the rest stance on the card.
    assert _pose(battle.mine) == _pose(battle.theirs) == _data()["stances"]["rest"]
    # Fight goes to the menu, drawn as a wide shot.
    s.press("confirm")
    assert s.mode == "menu"
    assert s.view().battle.shot == "wide"
    assert s.view().battle.message == "What will you do?"
    # Inspect looks at the rival first; L and R switch; B comes back to the card.
    again = _to_the_card(runtime_name)
    again.press("focus_right")
    assert again.view().battle.panel.focus == 2
    again.press("confirm")
    assert again.run("return s.inspect") == "foe"
    assert again.view().title == "Wobble 1/4"
    again.press("tab_next")
    assert again.view().title == "YOU"
    again.press("cancel")
    assert again.mode == "card" and again.view().battle.shot == "card"
    # Every fight begins on a card: win this one and the next opens on its own.
    again.press("focus_left", "confirm")
    assert again.mode == "menu"
    again.win()
    for _ in range(3):
        if again.mode == "camp":
            break
        again.press("cancel")
    assert again.mode == "camp"
    again.press("confirm")
    again.hear(card=False)
    assert again.mode == "card"


def test_card_numbers_come_from_the_rules(runtime_name):
    s = _to_the_card(runtime_name)
    rules = s.run("return fight_card(s.run)")
    card = s.view().battle.card
    rows = list(card.rows.values())
    pick = {
        "CORE": ("core_max", None),
        "BODY": ("body", None),
        "TOP HIT": ("hardest", "power"),
        "SPEED": ("speed", None),
        "AIM": ("aim", None),
    }
    assert [r.label for r in rows] == list(pick)
    for row in rows:
        key, inner = pick[row.label]
        mine, theirs = rules.player[key], rules.foe[key]
        if inner:
            mine, theirs = mine[inner], theirs[inner]
        assert (row.mine, row.theirs) == (str(mine), str(theirs))
        most = max(mine, theirs)
        assert row.mine_share == mine * 100 // most
        assert row.theirs_share == theirs * 100 // most
        lead = "both" if mine == theirs else ("mine" if mine > theirs else "theirs")
        assert row.lead == lead
    assert card.mine.name == "YOU"
    assert card.mine.line == rules.player.hardest.name.upper()
    assert card.theirs.line == rules.foe.hardest.name.upper()
    assert card.theirs.name == "Wobble 1/4"
    # Other numbers from the rules make another card: none is written in the screen.
    s.run("s.run.foe.core_max = 50; s.run.player.core_max = 50")
    first = list(s.view().battle.card.rows.values())[0]
    assert (first.mine, first.theirs, first.lead) == ("50", "50", "both")
    assert (first.mine_share, first.theirs_share) == (100, 100)
    s.run("s.run.foe.core_max = 40")
    first = list(s.view().battle.card.rows.values())[0]
    assert (first.mine_share, first.theirs_share, first.lead) == (100, 80, "mine")


def test_a_variant_is_shortened_to_fit_the_plate_then_left_off(runtime_name):
    s = _to_the_card(runtime_name)
    s.run("s.run.foe.variant = 'overclocked'")
    # "Wobble 1/4" leaves no room for any of the variant.
    assert s.view().battle.card.theirs.name == "Wobble 1/4"
    # A short owner takes as much of the variant as the plate holds.
    s.run("s.run.ladder, s.run.story = nil, { fight = 'clank' }")
    assert s.view().battle.card.theirs.name == "Clank Overcloc"
    s.run("s.run.foe.variant = 'rusted'")
    assert s.view().battle.card.theirs.name == "Clank Rusted"
    s.run("s.run.foe.variant = nil")
    assert s.view().battle.card.theirs.name == "Clank"


def test_each_move_picks_its_stance_by_source_slot(runtime_name):
    slots = ("head", "chest", "left_arm", "right_arm", "left_leg", "right_leg", "core")
    shipped = _data()["stances"]["move"]
    for side in ("player", "foe"):
        for slot in slots:
            s = Screen(runtime_name)
            _own_stances(s)
            seen = _told(
                s,
                f"{{ {{ type = 'move', side = '{side}', id = 'x', source_slot = '{slot}',"
                f" kind = 'strike', target = 'head' }},"
                f" {{ type = 'miss', side = '{side}', id = 'x', target = 'head' }} }}",
            )
            first = seen[0]
            mine, theirs = (first.mine, first.theirs) if side == "player" else (first.theirs, first.mine)
            assert _pose(mine) == f"move_{slot}", (side, slot)
            assert _pose(theirs) == "rest"
            assert first.shot == "wide"
    assert set(shipped) == set(slots)
    # Guard and utility moves, and skills that do not attack, take guard_move.
    for kind in ("guard", "utility"):
        s = Screen(runtime_name)
        _own_stances(s)
        seen = _told(
            s,
            f"{{ {{ type = 'move', side = 'player', id = 'x', source_slot = 'left_arm',"
            f" kind = '{kind}', target = 'self' }},"
            " { type = 'status_applied', side = 'player', status = 'brace', amount = 65 } }",
        )
        assert _pose(seen[0].mine) == "guard_move" and _pose(seen[1].mine) == "guard_move"
    s = Screen(runtime_name)
    _own_stances(s)
    seen = _told(
        s,
        "{ { type = 'skill', side = 'player', id = 'overclock' },"
        " { type = 'status_applied', side = 'player', status = 'lock', amount = 30 } }",
    )
    assert [_pose(b.mine) for b in seen] == ["guard_move", "guard_move"]
    # A skill followed by damage or a miss on the other side attacks, cost and all.
    s = Screen(runtime_name)
    _own_stances(s)
    seen = _told(
        s,
        "{ { type = 'skill', side = 'player', id = 'overclock' },"
        " { type = 'core_damage', side = 'player', amount = 6, core = 94, source = 'skill_cost' },"
        " { type = 'miss', side = 'player', id = 'x', target = 'head' } }",
    )
    assert [_pose(b.mine) for b in seen] == ["skill_attack"] * 3
    # A braced side rests in the braced stance.
    s = Screen(runtime_name)
    _own_stances(s)
    s.run("s.run.foe.status.brace = 50")
    assert _pose(s.view().battle.theirs) == "braced"
    assert _pose(s.view().battle.mine) == "rest"


def test_the_first_damage_of_an_attack_is_the_impact_shot(runtime_name):
    s = Screen(runtime_name)
    _own_stances(s)
    seen = _told(
        s,
        "{ { type = 'move', side = 'player', id = 'x', source_slot = 'right_arm', kind = 'strike',"
        " target = 'head' },"
        " { type = 'part_damage', side = 'foe', slot = 'head', amount = 12, health = 8, glancing = false },"
        " { type = 'part_damage', side = 'foe', slot = 'chest', amount = 3, health = 5, glancing = true },"
        " { type = 'core_damage', side = 'foe', amount = 4, core = 96, source = 'pass_through' },"
        " { type = 'move', side = 'foe', id = 'y', source_slot = 'left_leg', kind = 'strike',"
        " target = 'core' },"
        " { type = 'core_damage', side = 'player', amount = 9, core = 91, source = 'direct' },"
        " { type = 'part_damage', side = 'player', slot = 'chest', amount = 2, health = 3, glancing = true } }",
    )
    assert [b.shot for b in seen] == ["wide", "impact", "wide", "wide", "wide", "impact", "wide"]
    # No press is added: one view for each event that has words.
    hit = seen[1]
    assert (hit.impact.by, hit.impact["from"], hit.impact.to) == ("mine", "right_arm", "head")
    assert (hit.impact.amount, hit.impact.glancing) == ("-12", False)
    assert (_pose(hit.mine), _pose(hit.theirs)) == ("move_right_arm", "impact_defender")
    assert hit.foreground is None
    # Its words stay below the press line.
    assert hit.message == "Press A  (2 of 7)"
    assert list(hit.panel["items"].values()) == ["Foe HEAD takes 12."]
    # The rest of that attack's damage is told with the other side hurt.
    for later in (seen[2], seen[3]):
        assert (_pose(later.mine), _pose(later.theirs)) == ("move_right_arm", "hurt")
        assert later.impact is None
    # The rival's blow on the core is an impact of its own.
    core = seen[5]
    assert (core.impact.by, core.impact["from"], core.impact.to) == ("theirs", "left_leg", "core")
    assert (core.impact.amount, core.impact.glancing) == ("-9", False)
    assert (_pose(core.mine), _pose(core.theirs)) == ("impact_defender", "move_left_leg")
    assert (_pose(seen[6].mine), _pose(seen[6].theirs)) == ("hurt", "move_left_leg")
    # An attacking skill strikes from the core.
    s = Screen(runtime_name)
    seen = _told(
        s,
        "{ { type = 'skill', side = 'player', id = 'overclock' },"
        " { type = 'part_damage', side = 'foe', slot = 'chest', amount = 20, health = 5, glancing = false } }",
    )
    assert seen[1].shot == "impact" and seen[1].impact["from"] == "core"


def test_self_inflicted_core_damage_is_never_an_impact(runtime_name):
    s = Screen(runtime_name)
    _own_stances(s)
    seen = _told(
        s,
        "{ { type = 'move', side = 'player', id = 'ram', source_slot = 'core', kind = 'strike',"
        " target = 'chest' },"
        " { type = 'core_damage', side = 'player', amount = 6, core = 94, source = 'recoil' },"
        " { type = 'miss', side = 'player', id = 'ram', target = 'chest' },"
        " { type = 'skill', side = 'foe', id = 'overclock' },"
        " { type = 'core_damage', side = 'foe', amount = 6, core = 94, source = 'skill_cost' } }",
    )
    assert [b.shot for b in seen] == ["wide"] * 5
    assert all(b.impact is None for b in seen)
    # Recoil changes no stance: the ram goes on until its miss is told.
    assert [_pose(b.mine) for b in seen[:3]] == ["move_core"] * 3
    assert _pose(seen[1].theirs) == "rest"
    # Alone, with no blow before it, the cost or the recoil is no one's attack.
    s = Screen(runtime_name)
    _own_stances(s)
    seen = _told(s, "{ { type = 'core_damage', side = 'player', amount = 6, core = 94, source = 'recoil' } }")
    assert [b.shot for b in seen] == ["wide"]
    assert (_pose(seen[0].mine), _pose(seen[0].theirs)) == ("rest", "rest")


def test_a_miss_ducks_and_the_loser_goes_down(runtime_name):
    s = Screen(runtime_name)
    _own_stances(s)
    seen = _told(
        s,
        "{ { type = 'move', side = 'player', id = 'x', source_slot = 'right_leg', kind = 'strike',"
        " target = 'head' },"
        " { type = 'miss', side = 'player', id = 'x', target = 'head' },"
        " { type = 'fight_over', result = 'won', reason = 'core', turn = 1 } }",
    )
    assert (_pose(seen[0].mine), _pose(seen[0].theirs)) == ("move_right_leg", "rest")
    assert (_pose(seen[1].mine), _pose(seen[1].theirs)) == ("move_right_leg", "miss_defender")
    assert (_pose(seen[2].mine), _pose(seen[2].theirs)) == ("won", "lost")
    # The foe's miss ducks the player.
    s = Screen(runtime_name)
    _own_stances(s)
    seen = _told(
        s,
        "{ { type = 'move', side = 'foe', id = 'x', source_slot = 'head', kind = 'strike', target = 'head' },"
        " { type = 'miss', side = 'foe', id = 'x', target = 'head' },"
        " { type = 'fight_over', result = 'lost', reason = 'core', turn = 1 } }",
    )
    assert (_pose(seen[1].mine), _pose(seen[1].theirs)) == ("miss_defender", "move_head")
    assert (_pose(seen[2].mine), _pose(seen[2].theirs)) == ("lost", "won")
    # The won screens: the fight over, then salvage and refit at rest.
    s = Screen(runtime_name)
    _own_stances(s)
    s.run("s.run.foe.core = 1; s.run.player.core = 9999; s.run.player.core_max = 9999")
    ends = []
    for _ in range(1000):
        if s.mode not in ("talk", "menu", "list", "targets", "events"):
            break
        if s.mode == "events" and s.run("return s.queue[s.at].event.type") == "fight_over":
            battle = s.view().battle
            ends.append((_pose(battle.mine), _pose(battle.theirs)))
        s.press("confirm")
    assert ends and all(end == ("won", "lost") for end in ends)
    for mode in ("salvage", "equip"):
        assert s.mode == mode
        battle = s.view().battle
        assert (_pose(battle.mine), _pose(battle.theirs)) == ("rest", "rest")
        assert battle.shot == "wide"
        s.press("confirm")
    # A lost fight: the loser goes down.
    lost = Screen(runtime_name)
    _own_stances(lost)
    lost.force_loss()
    battle = lost.view().battle
    assert (_pose(battle.mine), _pose(battle.theirs)) == ("lost", "won")
    assert battle.shot == "wide"


def _rows(s, rows):
    s.run(f"s.bv.foreground.rows = {rows}")


def test_no_flags_gives_the_first_foreground_row(runtime_name):
    assert Screen(runtime_name, at="title").run("return s.told") == 0
    s = Screen(runtime_name)
    assert s.run("return next(s.flags)") is None
    first = _data()["foreground"]["rows"][0]
    assert first["requires"] == []
    assert s.view().battle.foreground == first["frames"][0]
    _rows(
        s,
        "{ { id = 'a', requires = {}, frames = { 'fa' } },"
        " { id = 'b', requires = { 'seen' }, frames = { 'fb' } } }",
    )
    assert s.view().battle.foreground == "fa"


def test_foreground_row_follows_flags(runtime_name):
    s = Screen(runtime_name)
    _rows(
        s,
        "{ { id = 'a', requires = {}, frames = { 'fa' } },"
        " { id = 'b', requires = { 'seen' }, frames = { 'fb' } },"
        " { id = 'c', requires = { 'seen', 'won' }, frames = { 'fc' } } }",
    )
    assert s.view().battle.foreground == "fa"
    s.run("s.flags.won = true")
    assert s.view().battle.foreground == "fa"
    s.run("s.flags.seen = true")
    assert s.view().battle.foreground == "fc"
    s.run("s.flags.won = nil")
    assert s.view().battle.foreground == "fb"
    s.run("s.flags = {}")
    assert s.view().battle.foreground == "fa"


def test_foreground_picture_choice_by_index(runtime_name):
    s = Screen(runtime_name)
    _rows(s, "{ { id = 'a', requires = {}, frames = { 'p1', 'p2', 'p3' } } }")
    for told, expected in ((0, "p1"), (1, "p2"), (2, "p3"), (3, "p1"), (7, "p2")):
        s.run(f"s.told = {told}")
        assert s.view().battle.foreground == expected
    # The count moves with each message pressed past, and never with time.
    s.run("s.told = 0")
    s.press("tick")
    assert s.run("return s.told") == 0 and s.view().battle.foreground == "p1"
    s.press("confirm", "confirm", "confirm")  # the list, a target, the turn
    assert s.mode == "events" and s.run("return s.told") == 0
    assert s.view().battle.foreground == "p1"
    pressed = 0
    while s.mode == "events":
        shot = s.view().battle
        if shot.shot == "wide":
            assert shot.foreground == ("p1", "p2", "p3")[pressed % 3]
        else:
            assert shot.foreground is None
        s.press("confirm")
        pressed += 1
        assert s.run("return s.told") == pressed
    assert pressed >= 2


def test_empty_row_sends_nothing(runtime_name):
    s = Screen(runtime_name)
    _rows(s, "{ { id = 'a', requires = {}, frames = {} } }")
    assert s.view().battle.foreground is None
    _rows(s, "{}")
    assert s.view().battle.foreground is None
    # Only a wide shot ever carries one.
    card = _to_the_card(runtime_name)
    _rows(card, "{ { id = 'a', requires = {}, frames = { 'p1' } } }")
    assert card.view().battle.foreground is None
    card.press("confirm")
    assert card.view().battle.foreground == "p1"


def test_flags_belong_to_the_run(runtime_name):
    s = Screen(runtime_name)
    assert s.run("return next(s.flags)") is None and s.run("return s.told") > 0
    s.run("s.flags.met_clank = true; s.flags.other = true; s.told = 5")
    # A reload in dev mode keeps them with the run.
    files = load_game_files("chimera_scrapyard")
    table = s.lua.table_from
    again = s.screen.new(table(files.data, recursive=True), table(files.ui, recursive=True), table({}))
    s.screen.restore(again, s.state)
    assert again["told"] == 5
    assert sorted(again["flags"].keys()) == ["met_clank", "other"]
    # A run is its own: starting over from the title begins with none.
    s.press("home")
    assert s.mode == "title"
    s.press("focus_up", "confirm")
    assert s.mode == "sure"
    s.press("focus_down", "confirm")
    assert s.run("return s.run ~= nil and s.run.story ~= nil")
    assert s.run("return next(s.flags)") is None and s.run("return s.told") == 0


def _packaged():
    import json

    return json.loads(USED.read_text(encoding="utf-8"))


def test_every_sent_stance_is_packaged(runtime_name):
    used = _packaged()
    stances = _data()["stances"]
    moves = set(stances["move"].values())
    one = {key: value for key, value in stances.items() if key != "move"}
    # What each size can be sent, from the table alone.
    wide = {
        one[k] for k in ("rest", "braced", "guard_move", "skill_attack", "miss_defender", "hurt", "won", "lost")
    } | moves
    impact = moves | {one["skill_attack"], one["impact_defender"], one["rest"]}
    assert wide <= set(used["s65"]), wide - set(used["s65"])
    assert impact <= set(used["s75"]), impact - set(used["s75"])
    assert {one["rest"]} <= set(used["s75"])
    # And what is sent while playing, shot by shot.
    sizes = {"wide": set(used["s65"]), "card": set(used["s75"]), "impact": set(used["s75"])}
    seen = set()
    for seed in (3, 7, 11, 219):
        s = Screen(runtime_name, seed=seed, at="title")
        s.old_help()
        s.press("confirm", "confirm", "confirm", "confirm")
        for number in range(400):
            battle = s.view().battle
            if battle is not None and battle.shot is not None:
                for side in (battle.mine, battle.theirs):
                    assert _pose(side) in sizes[battle.shot], (battle.shot, _pose(side))
                seen.add(battle.shot)
            if s.mode == "title":
                break
            s.press(INTENTS[number % len(INTENTS)] if number % 7 == 6 else "confirm")
    assert seen == {"wide", "card", "impact"}


def test_fight_menu_quit_confirms_saves_and_returns_to_title(runtime_name):
    s = Screen(runtime_name)
    assert list(s.view().battle.panel["items"].values())[-1] == "Quit"
    s.run("s.run.player.core = 66")
    s.press("focus_left", "confirm")
    assert s.mode == "quit" and s.message == "Save and quit?"
    s.press("cancel")
    assert s.mode == "menu" and s.view().battle.panel.focus == 4
    s.press("confirm", "confirm")
    assert s.mode == "title" and s.run("return s.page") == 2
    assert s.run("return s.run") is None
    assert s.run("return s.save.run") is not None
    again = _continued(s)
    assert again.mode == "menu" and again.run("return s.run.player.core") == 66


def test_battle_text_is_in_the_lower_panel_below_the_press_line(runtime_name):
    s = Screen(runtime_name)
    _stub_turn(
        s,
        "{ { type = 'move', side = 'player', id = 'x', source_slot = 'right_arm', kind = 'strike',"
        " target = 'head' },"
        " { type = 'part_damage', side = 'foe', slot = 'head', amount = 12, health = 8, glancing = false },"
        " { type = 'move', side = 'foe', id = 'y', source_slot = 'head', kind = 'strike', target = 'head' },"
        " { type = 'miss', side = 'foe', id = 'y', target = 'head' } }",
    )
    wide, impact = 0, 0
    while s.mode == "events":
        battle = s.view().battle
        words = s.run("return s.queue[s.at].line")
        items = list(battle.panel["items"].values())
        if battle.shot == "impact":
            impact += 1
            # The press line is the message; the words are the panel's line below it.
            assert battle.message.startswith("Press A  (")
            assert items == [words]
        else:
            wide += 1
            assert battle.message == ""
            assert items[0].startswith("Press A  (")
            assert items[1:] == [words]
        s.press("confirm")
    assert (wide, impact) == (3, 1)


def test_a_missing_battle_view_block_or_key_is_an_error_at_the_start(runtime_name):
    import copy

    files = load_game_files("chimera_scrapyard")
    s = Screen(runtime_name)
    table = s.lua.table_from

    def start(ui):
        return s.screen.new(table(files.data, recursive=True), table(ui, recursive=True), table({}))

    start(copy.deepcopy(files.ui))
    without = {key: value for key, value in files.ui.items() if key != "battle_view"}
    with pytest.raises(Exception, match="battle_view is missing"):
        start(without)
    for path in (
        ("card_title",),
        ("stances", "rest"),
        ("stances", "lost"),
        ("stances", "move", "head"),
        ("stances", "move", "core"),
        ("foreground", "rows"),
    ):
        broken = copy.deepcopy(files.ui)
        node = broken["battle_view"]
        for key in path[:-1]:
            node = node[key]
        del node[path[-1]]
        with pytest.raises(Exception, match="battle_view." + ".".join(path)):
            start(broken)
