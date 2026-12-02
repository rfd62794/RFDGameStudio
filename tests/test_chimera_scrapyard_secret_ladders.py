"""test_chimera_scrapyard_secret_ladders.py — Scrapyard rules queue, slice rq-11:
secret roads from data triggers on the lasting record.

Three secret ladders — one per act — are zone rows in data.yaml flagged
`secret: true`, hidden as "?" until the record earns the `when` condition
data/secrets.yaml names: a full brand set collected (`set:<Brand>`), a road
cleared wearing a full set (`set_clear:<zone>:<Brand>` — the
record.set_clears mark, save record version 4), all roads cleared
(`all_cleared`), a visible percentage reached (`percent:<n>`). `when` is
the shared condition rule — the flat match engine/systems/tutorial.lua
runs; the planned engine/systems/signals.lua is not on this base, so
secrets.lua builds the signal and runs the same match itself in a thin
wrapper (no engine code moves). Rewards are ids: a secret big character
met at the ladder's top (masked in list_characters until the fight starts)
and an alternate skin pack earned on the clear — looks only, no rule
effect. Entries are hidden until earned and never in the visible
percentage.
"""

import copy
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

import lupa
import lupa.lua53
import lupa.lua54
import pytest
import yaml

from studio.executor import Executor
from studio.loader import load_game_files
from studio.runtime import load_game

pytestmark = pytest.mark.chimera_scrapyard

ROOT = Path(__file__).parent.parent
GAME_DIR = ROOT / "games" / "chimera_scrapyard"
DATA = yaml.safe_load((GAME_DIR / "data.yaml").read_text(encoding="utf-8"))
SECRETS = yaml.safe_load(
    (GAME_DIR / "data" / "secrets.yaml").read_text(encoding="utf-8"))
CHAR_DATA = yaml.safe_load(
    (GAME_DIR / "data" / "characters.yaml").read_text(encoding="utf-8"))
ZONES = {z["id"]: z for z in DATA["zones"]}
ZONE_IDS = ["rust_yard", "cold_storage", "slag_row"]
SECRET_ZONE_IDS = ["relay_roost", "cold_cellar", "embers_attic"]
LADDERS = {r["zone"]: r for r in SECRETS["secret_ladders"]}
PACKS = {p["id"]: p for p in SECRETS["skin_packs"]}
SLOTS = ["head", "chest", "left_arm", "right_arm", "left_leg", "right_leg"]
FULL_SET = {b: {s: f"{b}_{s}" for s in SLOTS}
            for b in ("Quicksilver", "Icevault", "Trueflame")}


@pytest.fixture(scope="module")
def session():
    return load_game("chimera_scrapyard", seed=42)


@pytest.fixture(scope="module")
def c(session):
    return session.executor.call


def _greedy(c, state):
    best = None
    for m in c("list_moves", state, "player"):
        if not m["usable"] or (m.get("power") or 0) <= 0:
            continue
        for t in c("list_targets", state, m["id"]):
            if t["allowed"]:
                v = t["hit_chance"] * (t["part_damage"] + t["core_damage"])
                if best is None or v > best[0]:
                    best = (v, m["id"], t["target"])
    return best[1], best[2]


def _final_fight(c, st, zone_id):
    """Place `st` on the final rung of `zone_id` and enter it: the same trick
    the record tests use — a crafted ladder position makes enter_zone climb
    the top rung."""
    st = copy.deepcopy(st)
    st["phase"] = "won"
    st["ladder"] = {"zone_id": zone_id, "rung": ZONES[zone_id]["rungs"] - 1,
                    "rungs": ZONES[zone_id]["rungs"], "final": False}
    res = c("enter_zone", st, zone_id)
    assert res["state"]["ladder"]["final"] is True
    return res["state"]


def _final_win(c, st, zone_id):
    """A state that has just won the top rung of `zone_id`'s ladder."""
    st = _final_fight(c, st, zone_id)
    st["foe"]["core"] = 0
    action, target = _greedy(c, st)
    st = c("take_turn", st, action, target)["state"]
    assert st["phase"] == "won"
    return st


def _run_with_record(c, record, seed=5, build=None):
    """A real run state seeded with `record` (and a build when given)."""
    opts = {"record": record}
    if build is not None:
        opts["build"] = build
    return c("new_run", seed, opts)


def _quicksilver_record():
    """The record fact `set:Quicksilver` reads: all six Quicksilver parts
    collected."""
    return {"collected": {pid: True for pid in FULL_SET["Quicksilver"].values()}}


# ---- data: the trigger rows and their zones are real, consistent data ------------


def test_data_secret_ladders_are_consistent() -> None:
    """Every ladder names a `secret`-flagged zone holding one `secret`-flagged
    stage; every grant names a real secret character or a real skin pack; the
    when keys are the ones the signal knows."""
    chars = {ch["id"]: ch for ch in CHAR_DATA["characters"]}
    when_keys = set()
    for row in SECRETS["secret_ladders"]:
        z = ZONES[row["zone"]]
        assert z.get("secret") is True, row["zone"]
        assert len(z["stages"]) == 1 and z["stages"][0].get("secret") is True
        assert z["final"]["character"] in {
            g["id"] for g in row["grants"] if g["kind"] == "character"}
        assert chars[z["final"]["character"]].get("secret") is True
        for g in row["grants"]:
            if g["kind"] == "character":
                assert g["id"] in chars and chars[g["id"]].get("secret") is True
            elif g["kind"] == "skins":
                assert g["id"] in PACKS
                assert PACKS[g["id"]]["brand"] == z["final"]["brand"]
            else:
                raise AssertionError(f"unknown grant kind {g['kind']!r}")
        when_keys.update(row["when"])
    for k in when_keys:
        assert (k == "all_cleared" or k.startswith("set:")
                or k.startswith("set_clear:") or k.startswith("percent:")), k
    # one secret ladder per act, each its own zone and stage
    assert [r["zone"] for r in SECRETS["secret_ladders"]] == SECRET_ZONE_IDS
    assert len({z["stages"][0]["id"] for z in DATA["zones"]
                if z.get("secret")}) == 3


# ---- hidden until earned ----------------------------------------------------------


def test_every_ladder_is_masked_until_earned(c) -> None:
    rows = c("secret_ladders", {"record": {}})
    assert len(rows) == 3
    for r in rows:
        assert r == {"id": "?", "name": "?", "zone": "?",
                     "earned": False, "cleared": False, "secret": True}
    # a fresh run reveals nothing anywhere: the road list, the areas page,
    # the characters page all stay ordinary
    st = c("new_run", 5)
    assert [r["id"] for r in c("list_zones", st)] == ZONE_IDS
    assert [r["id"] for r in c("area_states", st)] == ZONE_IDS


def test_secret_skins_are_masked_until_a_clear(c) -> None:
    rows = c("secret_skins", {"record": {}})
    assert rows == [{"id": "?", "name": "?", "earned": False, "secret": True}] * 3


# ---- each trigger -------------------------------------------------------------------


def test_set_collected_trigger_earns_the_roost(c) -> None:
    """`set:Quicksilver`: every part of the brand collected."""
    # five of six is not a full set
    five = _quicksilver_record()
    five["collected"].pop("Quicksilver_right_leg")
    rows = c("secret_ladders", {"record": five})
    assert all(r["earned"] is False for r in rows)
    # all six earns relay_roost; the other two stay masked
    rows = c("secret_ladders", {"record": _quicksilver_record()})
    assert rows[0]["id"] == "relay_roost" and rows[0]["zone"] == "relay_roost"
    assert rows[0]["earned"] is True and rows[0]["cleared"] is False
    assert rows[1]["id"] == "?" and rows[2]["id"] == "?"
    # the ladder joins the road list once earned
    st = _run_with_record(c, _quicksilver_record())
    ids = [r["id"] for r in c("list_zones", st)]
    assert ids == ZONE_IDS + ["relay_roost"]


def test_set_clear_trigger_earns_the_cellar(c) -> None:
    """`set_clear:cold_storage:Icevault`: the road was cleared wearing a full
    Icevault set — the record's own fact."""
    rec = {"set_clears": {"cold_storage:Icevault": True}}
    rows = c("secret_ladders", {"record": rec})
    assert rows[1]["id"] == "cold_cellar" and rows[1]["earned"] is True
    assert rows[0]["id"] == "?" and rows[2]["id"] == "?"
    # a different zone's set-clear does not open it
    rec2 = {"set_clears": {"rust_yard:Quicksilver": True}}
    assert all(r["earned"] is False
               for r in c("secret_ladders", {"record": rec2}))


def test_all_cleared_and_percent_trigger_earns_the_attic(c) -> None:
    """`all_cleared` + `percent:50`: every ordinary area cleared AND the
    visible percentage at 50 or more — the `when` match needs every key."""
    all_cleared = {"cleared": {z: True for z in ZONE_IDS}}
    rows = c("secret_ladders", {"record": all_cleared})
    assert all(r["earned"] is False for r in rows)  # percent still short
    # push the visible percentage past 50 with a full part collection
    rec = {"cleared": dict(all_cleared["cleared"]),
           "collected": {p["id"]: True for p in DATA["parts"]}}
    rows = c("secret_ladders", {"record": rec})
    # full collection earns the roost too; the attic is the check here
    assert rows[2]["id"] == "embers_attic" and rows[2]["earned"] is True
    # percent alone is not enough
    rec2 = {"collected": {p["id"]: True for p in DATA["parts"]}}
    assert c("secret_ladders", {"record": rec2})[2]["id"] == "?"


# ---- the gate: refused until earned -------------------------------------------------


def test_enter_zone_refuses_an_unearned_secret_ladder(c) -> None:
    st = c("new_run", 5)
    res = c("enter_zone", st, "relay_roost")
    assert res["state"] == st  # refusal returns the same state
    assert res["events"][0]["type"] == "invalid"
    res = c("enter_zone", st, "cold_cellar")
    assert res["state"] == st and res["events"][0]["type"] == "invalid"
    res = c("enter_zone", st, "embers_attic")
    assert res["state"] == st and res["events"][0]["type"] == "invalid"


def test_an_earned_secret_ladder_enters_and_plays(c) -> None:
    st = _run_with_record(c, _quicksilver_record())
    res = c("enter_zone", st, "relay_roost")
    assert res["state"]["phase"] == "fight"
    assert res["state"]["ladder"]["zone_id"] == "relay_roost"
    assert res["events"][0]["type"] == "fight_begin"
    # the visit marks the secret zone open — revealed stays revealed
    rec = c("record_get", res["state"])
    assert rec["open"]["relay_roost"] is True
    # and its one secret stage is seen
    assert rec["stages"]["pigeon_perch"] is True


# ---- rewards: met character on the top rung, skins on the clear ---------------------


def test_the_secret_character_is_met_at_the_top_and_masked_until(c) -> None:
    rows = c("list_characters", {"record": {}})
    secret_rows = [r for r in rows if r.get("secret")]
    assert [r["id"] for r in secret_rows] == ["?", "?", "?"]
    # climb to the roost's top rung: the fight starting marks the big character
    st = _run_with_record(c, _quicksilver_record())
    st = _final_fight(c, st, "relay_roost")
    rec = c("record_get", st)
    assert rec["met"]["postmaster_pidge"] is True
    rows = c("list_characters", st)
    # masked rows all read "?", so check the reveal by position in data order
    assert rows[3]["id"] == "postmaster_pidge" and rows[3]["met"] is True
    assert rows[4]["id"] == "?" and rows[5]["id"] == "?"  # still masked


def test_a_clear_earns_the_skin_pack_and_marks_the_ladder(c) -> None:
    st = _run_with_record(c, _quicksilver_record())
    st = _final_win(c, st, "relay_roost")
    rec = c("record_get", st)
    assert rec["cleared"]["relay_roost"] is True
    rows = c("secret_ladders", st)
    assert rows[0]["cleared"] is True and rows[0]["earned"] is True
    grants = {g["kind"]: g for g in rows[0]["grants"]}
    assert grants["character"]["id"] == "postmaster_pidge"
    assert grants["character"]["met"] is True
    assert grants["skins"]["id"] == "messenger_chrome"
    assert grants["skins"]["earned"] is True
    skins = c("secret_skins", st)
    assert skins[0]["id"] == "messenger_chrome"
    assert skins[0]["brand"] == "Quicksilver" and skins[0]["earned"] is True
    assert {p["id"] for p in skins[0]["palettes"]} == {
        "dawn_post", "dusk_run", "night_route"}
    assert skins[1]["id"] == "?" and skins[2]["id"] == "?"


# ---- a full-set clear writes the record fact -----------------------------------------


def test_clearing_a_road_wearing_a_full_set_marks_set_clears(c) -> None:
    """The `set_clear` trigger reads a mark the clear itself writes — a real
    cold_storage win while wearing all six Icevault parts."""
    st = c("new_run", 7, {"build": FULL_SET["Icevault"]})
    st = _final_win(c, st, "cold_storage")
    rec = c("record_get", st)
    assert rec["cleared"]["cold_storage"] is True
    assert rec["set_clears"]["cold_storage:Icevault"] is True
    # the mark earns the cellar right away
    rows = c("secret_ladders", st)
    assert rows[1]["id"] == "cold_cellar" and rows[1]["earned"] is True


def test_a_clear_without_a_full_set_marks_no_set_clear(c) -> None:
    st = c("new_run", 7)  # starter build: mixed brands, no full set
    st = _final_win(c, st, "rust_yard")
    rec = c("record_get", st)
    assert rec["cleared"]["rust_yard"] is True
    assert rec["set_clears"] == {}
    # five of one brand is not a full set either
    build = dict(FULL_SET["Icevault"])
    build["right_leg"] = "leg_sprint"
    st = c("new_run", 7, {"build": build})
    st = _final_win(c, st, "rust_yard")
    assert c("record_get", st)["set_clears"] == {}


# ---- never in the visible percentage --------------------------------------------------


def test_secrets_are_counted_apart_never_in_the_percentage(c) -> None:
    base = {"discovered": {p["id"]: True for p in DATA["parts"][:15]},
            "met": {"junk_queen": True}, "open": {"rust_yard": True},
            "stages": {"crane_dock": True}}
    plain = c("record_progress", {"record": base})
    # earned: the roost's trigger holds but no mark has landed yet
    earned = dict(base)
    earned["collected"] = {pid: True for pid in FULL_SET["Quicksilver"].values()}
    prog = c("record_progress", {"record": earned})
    # the secret area counts in the secrets tally — never an ordinary total
    assert prog["total"] == plain["total"]
    assert prog["percent"] != 0 and prog["total"] == 45
    assert prog["pages"]["areas"]["secrets"] == 1
    assert prog["secrets"] >= 1
    # cleared + met + stage seen: more secret marks, still never in a total
    st = _run_with_record(c, _quicksilver_record())
    st = _final_win(c, st, "relay_roost")
    rec = c("record_get", st)
    prog2 = c("record_progress", st)
    assert prog2["total"] == 45
    assert prog2["pages"]["areas"]["total"] == 3
    assert prog2["pages"]["areas"]["secrets"] == 1
    assert prog2["pages"]["stages"]["secrets"] == 1
    assert prog2["pages"]["characters"]["secrets"] == 1
    assert prog2["secrets"] == 3
    # the ordinary road is untouched: three areas, order and next as before
    uc = c("unlock_check", st)
    assert uc["order"] == ZONE_IDS
    assert [r["id"] for r in c("area_states", st)] == ZONE_IDS


def test_secret_marks_merge_and_survive_a_run_fold(c) -> None:
    """set_clears is a record set: merges union it, record_from_run keeps it."""
    a = {"set_clears": {"cold_storage:Icevault": True}}
    b = {"set_clears": {"rust_yard:Quicksilver": True}}
    m = c("record_merge", a, b)
    assert m["set_clears"] == {"cold_storage:Icevault": True,
                              "rust_yard:Quicksilver": True}
    st = _run_with_record(c, a)
    folded = c("record_from_run", st)
    assert folded["set_clears"]["cold_storage:Icevault"] is True


# ---- determinism ---------------------------------------------------------------------


def _runtime_caller(module):
    files = load_game_files("chimera_scrapyard")
    src = files.engine_source + "\n\n" + files.logic
    ex = Executor.__new__(Executor)
    ex._lua = module.LuaRuntime(unpack_returned_tuples=True)
    ex._lua.execute(src)
    return ex.call


def test_secret_calls_identical_on_lua53_lua54_and_default(c) -> None:
    callers = [_runtime_caller(lupa.lua53), _runtime_caller(lupa.lua54),
               _runtime_caller(lupa), c]
    rec = {"collected": {pid: True for pid in FULL_SET["Quicksilver"].values()},
           "set_clears": {"cold_storage:Icevault": True},
           "cleared": {"relay_roost": True}}
    out = []
    for f in callers:
        st = {"record": rec}
        out.append((f("secret_ladders", st), f("secret_skins", st),
                    [r["id"] for r in f("list_zones", st)],
                    f("record_progress", st)))
    assert out[0] == out[1] == out[2] == out[3]
