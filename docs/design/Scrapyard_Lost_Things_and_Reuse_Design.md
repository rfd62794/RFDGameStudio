# Lost Things, and building from shared parts

Plan, 2026-11-29, approved direction. Adds to the character, dialogue and tutorial designs. Items and
conditions are first drafts.

## 1. Lost Things

Characters move between locations (see `Scrapyard_Runs_Rotation_and_Lore_Design.md`): a place below is
where the thing is found, not where its owner always waits.

Every character is looking for something. Finding it, and choosing to give it back, is how their story
moves on.

| Character | Lost thing | Where | How |
|---|---|---|---|
| Wobble | Golden bolt | Junk Throne | Beat the Junk Queen |
| Clank | Bell clapper | Crane Dock, night | Block three hits in one fight against Clank |
| Sprocket | First button | Scrap Market | Win while wearing a part taken from Sprocket |
| Zip | The message's name | Any area | Meet Zip in three different areas |
| Junk Queen | A letter nobody collected | Rust secret stage | Return Wobble's bolt first |
| Shiver | Lantern glass | Freezer Dock, dawn | Win without losing an arm or leg |
| Snowplow | Plow tooth | Icicle Vault | Repair a broken part, then win the area |
| Skater Sue | Left skate blade | Icicle Vault, night | Break a rival's head |
| Mitten | The other mitten | Frost Hall | Heal in the fight, and win it |
| Frost Giant | Warm ember | Foundry Floor | Carry it from the forge back to Frost Hall |
| Kettle | Whistle | Foundry Floor, day | Clear the area wearing a full brand set |
| Bellows | Brass valve | Molten Bridge | Win a fight of ten turns or more |
| Tongs | The borrowed coal | Molten Bridge, night | Offer a taken part back to its owner |
| Anvil | Maker's mark | Forge secret stage | Rematch and win after losing to Anvil |
| Old Ladle | Tasting spoon | Big Forge | Clear the area using the spare frame |
| One-Eye Smith | A child's drawing of the rig | Big Forge | Return every other lost thing in act 3 |
| Handler | The remote | Act 3 ending | The final choice |

### Rules

- **Never gone for good.** Every condition can be tried again. A story loss is the one exception to a
  character returning; see `Scrapyard_All_Ages_Story_Rework_Design.md`.
- **Hints come from people.** After you meet an owner, another character tells where to look. Zip
  carries rumours.
- Progress is shown where it can be counted, such as `2 of 3`.
- A found thing goes to your Lost Things bag, kept in the lasting record. The Gallery has a page for it.
- **Give back or keep** is your choice. Giving it back opens their next story talk and a reward: an
  alternate skin, a secret ladder or a secret character. Keeping it is allowed; you can give it later.
- A condition ships only when the play it needs exists (stages and time of day, brand sets, the spare
  frame, offering parts back).

## 2. One condition system, four uses

`engine/systems/tutorial.lua` already matches a rule against a signal from play. Move that matching
into a shared module, for example `engine/systems/signals.lua` (conditions, counters, once-only), and
use it for:

1. tutorial hints,
2. choosing dialogue,
3. lost things,
4. secret ladder triggers.

Rules report what happened; the module decides what it unlocks; screens only show it. Data stays in
each game. Pure Lua, so handheld, PC and web agree, and another game can use it unchanged.

## 3. Reuse first

Before a new system is built: look in the Studio, then in Elder Ichor, then at openly licensed code.
Build it in the shared engine when a second user is real or clearly coming (ADR-014).

| Need | Start from |
|---|---|
| Saving | `engine/framework/save.lua`, shared web persistence, the storage contract in the shared save design (taken from Elder Ichor's storage interface) |
| Conditions | `engine/systems/tutorial.lua` |
| Effects, animation | PRs #299 and #298 |
| Odds, inventory, combat | `engine/systems/` |
| Phone and web performance | Elder Ichor's quality levels and frame-rate governor |
| Shared instances, later | Elder Ichor's stream, session and rate-limit modules, after its safety review |

### Bringing parts over from Elder Ichor

Its reuse ledger counts 39 files reusable now and 472 after work, 112 of those with unknown origin.
Only code with a known origin crosses, by the ADR-025 checklist: no game-server references, no upstream
names or numbers, no personal paths, fresh history, tests included, a named user, and the private copy
replaced afterwards. Nothing under the upstream community licence is brought over.
