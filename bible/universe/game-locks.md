---
title: "Per-game lock table"
type: "universe_locks"
status: "proposal"
last_updated: "2026-11-29"
---

# Per-game lock table

One row per game. Built on 2026-11-29 from `bible/games/` and the headers of `games/*/data.yaml`.
**This table does not read or restate any game's story.** It only points at the file that does.

Every game below is a **Middle**: its own world. The table does not place any game before or after the
Warp (see `the-warp.md`). In particular, VoidDrift stays one world whose pilot never leaves; it is not placed
after any warp, and its forbidden questions stay forbidden.

How to read it:

- **Locked canon file:** the one file the game's owner points at when a story question comes up. It
  wins over everything in this folder.
- **Locked open:** questions that game never answers. Only VoidDrift has this written down so far.
- **Echo allowed:** the shared constants (1 Shard, 2 Unknowing One, 3 Memory Fragments, 4 Dark Horizon)
  the game may echo. **Sealed** means none, until the owner opens it.
- Every "allowed" cell below is a **recommendation**, not a decision.

## Games with a locked or proposed story

| Game | Folder | Locked canon file | Locked open | Echo allowed | Own form |
|---|---|---|---|---|---|
| VoidDrift | `bible/games/voiddrift/` | `docs/narrative_canon.md` in the VoidDrift repository (locked 2026-04-27) | What the player was; what the Signal is; whether escape was possible; what the station AI experiences; how resources cross | 1, 2, 3, 4 (it is where the seeds are strongest). It may **receive** echoes only if its own canon is not touched | a signal, a merged player, Signal Log fragments, the black hole edge |
| VoidRift Redux | `bible/games/voidrift-redux/` | `bible/games/voidrift-redux/gdd.md` (not yet marked locked) | Same as VoidDrift until its owner says otherwise | Sealed until the owner names its lock file | to be decided |
| Chimera Mech Scrap Crawl (id `chimera_scrapyard`) | `games/chimera_scrapyard/` | `docs/superpowers/specs/2026-11-29-chimera-scrapyard-demo-design.md`, section 15 (proposal, **not yet locked**) | What the shard in the player is; who built the rig; whether the player can be unmade | 1, 2, 3, 4 (all four are already in its premise) | a core shard, a handler picture, three flashbacks, an empty horizon |

## Games with no written story lock (sealed)

These have a game folder or a bible entry but no file the owner has pointed at as locked canon. They are
**sealed**: no echoes until a lock file is named.

| Game | Folder | Where a lock file would go | Echo allowed |
|---|---|---|---|
| Chimera Wilds | `games/chimera_wilds/` | its own design doc | Sealed. Recommended first: 1 (it shares the part and core rules) |
| ScrapCrawl | `games/scrapcrawl/` | its own design doc | Sealed. A different game from Chimera Mech Scrap Crawl |
| Mutant Battle Ball | `bible/games/mutant-battle-ball/` and `games/mutant_battle_ball/` | `bible/games/mutant-battle-ball/gdd.md` | Sealed |
| Dissonance Depths | `games/dissonance/` | its own design doc | Sealed. Recommended first: 3 and 4 |
| Brewfield | `games/brewfield/` | its own design doc | Sealed |
| Choke Point | `games/choke_point/` | its own design doc | Sealed |
| Derby Sim | `games/horse_racing/` | its own design doc | Sealed |
| Wire and Rust | `games/wire_rust/` | its own design doc | Sealed |
| Shoal | `bible/games/shoal/` and `games/shoal/` | `bible/games/shoal/gdd.md` | Sealed. Recommended first: 4 |
| SlimeWorld | `bible/games/slimeworld/` and `games/slimeworld/` | `bible/games/slimeworld/gdd.md` | Sealed |
| Slime Coin | `bible/games/slime-coin/` and `games/slime_coin/` | `bible/games/slime-coin/gdd.md` | Sealed. Recommended first: 1 |
| Slime Breeder | `bible/games/slime-breeder/` | `bible/games/slime-breeder/gdd.md` | Sealed |
| Snake Roguelike (Rogue Slither) | `bible/games/rogue-slither/` and `games/slither_rogue/` | `bible/games/rogue-slither/gdd.md` | Sealed |
| Ant Colony | `bible/games/ant-colony/` | `bible/games/ant-colony/gdd.md` | Sealed |
| Planet of Greed | `bible/games/planetofgreed/` | `bible/games/planetofgreed/gdd.md` | Sealed |
| Trinity Siege | `bible/games/trinity-siege/` | `bible/games/trinity-siege/gdd.md` | Sealed |
| 7 Days to Fry | `bible/games/7-days-to-fry/` | `bible/games/7-days-to-fry/gdd.md` | Sealed |

The "Recommended first" notes come only from each game's name and kind. Nobody has read those games for
story. Treat them as a guess to check, never as fact.

## What the table must keep true

- Every game in `games/` and `bible/games/` appears once. If a game is missing, add its row.
- No game may allow a constant that its locked file forbids.
- A row changes only when the owner says so, and the change is recorded in that game's own file first.
