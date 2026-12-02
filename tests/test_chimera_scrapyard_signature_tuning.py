"""test_chimera_scrapyard_signature_tuning.py — Scrapyard rules queue, slice rq-2b:
move the median turns-per-fight toward 10 to 12 by raising signature power.

The slice raised every wave-1 brand signature strike's power by a flat +10 — the
largest uniform bump the starter risk labels allow (rust_yard's Low band breaks
above it; cold_storage's Moderate and slag_row's High still hold). The ladder
finals are full brand bodies, so the same moves arm them: win7 re-recorded
90/70/50 -> 79/66/39, labels unchanged. Scrap signature moves are the
pinned-fight surface (tests/fixtures/chimera_scrapyard_pinned.json is
never-change): this file pins them by name so a later tuning pass cannot move
one silently.

Same commit: the Quicksilver 6-tier declared power 15 + accuracy 9, which
measured a 17.6% real gain (> 15% set_max, > 20% combined). The violation was
slice-induced, not pre-existing: base 8dcb87bd measured 13.91% (a pass); this
slice's own +10 signature powers pushed QS6 to ~17.6% before the power_pct
15->7 fix, and the pre-push full suite exposed it. The tier's power_pct was
lowered to 7 (measured 14.6% / 19.6%); the QS seeded fights below are
recorded against that corrected tier. The shipped median turns-per-fight is
14.0 — the 13.0 reported for this slice was measured before the Quicksilver
nerf.
"""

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
PART_DATA = {p["id"]: p for p in DATA["parts"]}
MOVES = {m["id"]: m for m in DATA["moves"]}
SLOTS = ["head", "chest", "left_arm", "right_arm", "left_leg", "right_leg"]
BRANDS = ("Trueflame", "Icevault", "Quicksilver")

# the pinned-fight surface: every signature move on a scrap-pool part, as shipped
SCRAP_SIGNATURES = {
    "headbutt": (20, 20, 10, 0, None),
    "target_lock": (0, 0, 4, 0, {"name": "lock", "value": 30}),
    "brace": (0, 0, 3, 2, {"name": "brace", "value": 50}),
    "rake": (34, 20, 12, 0, None),
    "piston_slam": (55, 5, 3, 0, {"name": "core_pass", "value": 20}),
    "pinch": (36, 25, 10, 0, None),
    "hold": (10, 25, 4, 0, {"name": "hold", "value": 1}),
    "kick": (22, 20, 12, 0, None),
    "stomp": (28, 20, 8, 0, {"name": "stagger", "value": 30}),
    "dash": (18, 25, 8, 1, None),
    "shore_up": (0, 0, 2, 0, {"name": "repair", "value": 12}),
    "bulwark": (0, 0, 3, 2, {"name": "brace", "value": 65}),
    "evade": (0, 0, 3, 1, {"name": "evade", "value": 30}),
}

# the tuned numbers: shipped power + 10, asserted by name
BRAND_STRIKE_POWER = {
    "forge_slam": 56, "cyclops_crush": 72, "cinder_jab": 44,
    "bellows_dash": 32, "anvil_kick": 42,
    "glacier_smash": 62, "jotun_slam": 70, "ice_grip": 24,
    "frost_slide": 30, "rime_stamp": 38,
    "talon_flick": 52, "swift_jab": 38, "silver_hook": 44,
    "winged_heel": 36, "quicksilver_lash": 32,
}

# seeded turns-per-fight per full brand body vs the classic foe (recorded at +10)
BRAND_BODY_FIGHTS = {
    "Trueflame": {"wins": 15,
                  "turns": [2, 2, 3, 4, 4, 4, 6, 6, 7, 7, 8, 9, 9, 13, 14, 15, 16, 16, 19, 24]},
    "Icevault": {"wins": 15,
                 "turns": [2, 3, 4, 4, 5, 6, 7, 8, 8, 9, 12, 12, 14, 14, 15, 16, 18, 20, 34, 60]},
    "Quicksilver": {"wins": 18,
                    "turns": [4, 4, 4, 5, 5, 5, 6, 6, 6, 7, 7, 8, 9, 9, 9, 11, 12, 13, 14, 20]},
}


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


# ---- the data contract -------------------------------------------------------


def test_scrap_signature_moves_keep_the_shipped_numbers() -> None:
    """Scrap signature rows are the pinned-fight surface: nothing may move."""
    scrap_ids = {p["id"] for p in DATA["parts"] if p.get("pool") == "scrap"}
    got = {}
    for m in DATA["moves"]:
        if m["part"] in scrap_ids:
            got[m["id"]] = (m["power"], m["accuracy"], m["uses"], m["priority"],
                            m.get("effect"))
    assert got == SCRAP_SIGNATURES


def test_every_brand_signature_strike_carries_the_bump() -> None:
    """The +10 is on every wave-1 brand signature strike, named by id."""
    by_id = {p["id"]: p for p in DATA["parts"]}
    for move_id, power in BRAND_STRIKE_POWER.items():
        m = MOVES[move_id]
        assert m["power"] == power and m["kind"] == "strike", move_id
        assert by_id[m["part"]].get("brand") in BRANDS
    # and the brand guard/utility signatures were not touched (power still 0)
    for m in DATA["moves"]:
        if by_id[m["part"]].get("brand") and m["kind"] in ("guard", "utility"):
            assert m["power"] == 0 and m["effect"], m["id"]


def test_a_brand_limb_basic_still_scales_off_the_signature(c) -> None:
    """The rq-2 Basic derives 40% of the signature: the bump carries through."""
    st = c("begin_fight", c("new_run", 5, {"build": {
        **{s: f"Trueflame_{s}" for s in SLOTS}}}))["state"]
    rows = {r["source_slot"]: r for r in c("list_moves", st, "player") if r.get("basic")}
    assert rows["left_arm"]["power"] == MOVES["forge_slam"]["power"] * 40 // 100 == 22


# ---- tuned fights are shorter and replay exactly --------------------------------


def test_seeded_brand_body_fights_match_the_record(c) -> None:
    """20 seeded fights per full brand body vs the classic foe: wins and the
    sorted turn list are the record of this slice's tuning."""
    for brand, want in BRAND_BODY_FIGHTS.items():
        build = {s: f"{brand}_{s}" for s in SLOTS}
        turns, wins = [], 0
        for seed in range(1, 21):
            st = c("begin_fight", c("new_run", seed, {"build": build}))["state"]
            while st["phase"] == "fight":
                a, t = _greedy(c, st)
                st = c("take_turn", st, a, t)["state"]
            wins += st["phase"] == "won"
            turns.append(st["turn_no"])
        assert wins == want["wins"] and sorted(turns) == want["turns"], brand


# ---- determinism ----------------------------------------------------------------


def _runtime_caller(module):
    files = load_game_files("chimera_scrapyard")
    src = files.engine_source + "\n\n" + files.logic
    ex = Executor.__new__(Executor)
    ex._lua = module.LuaRuntime(unpack_returned_tuples=True)
    ex._lua.execute(src)
    return ex.call


def test_tuned_move_numbers_identical_on_lua53_lua54_and_default(c) -> None:
    callers = [_runtime_caller(lupa.lua53), _runtime_caller(lupa.lua54), _runtime_caller(lupa), c]
    out = []
    for f in callers:
        st = f("begin_fight", f("new_run", 5, {"build": {
            s: f"Trueflame_{s}" for s in SLOTS}}))["state"]
        moves = {m["id"]: (m["power"], m["uses_max"])
                 for m in f("list_moves", st, "player")}
        targets = [(t["hit_chance"], t["part_damage"], t["core_damage"])
                   for t in f("list_targets", st, "forge_slam")]
        out.append((moves, targets))
    assert out[0] == out[1] == out[2] == out[3]
