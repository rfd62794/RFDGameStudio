# Front menu, collection and unlocks

Plan, 2026-11-29, approved direction. Targets: Miyoo, PC, web, phone and tablet.

## Front

1. The desert scrapyard picture, **PRESS START**, and a few bots standing in the yard.
2. The bots are random mixes from the whole part library, found or not. Seeing one on the front
   discovers nothing. They use their own random numbers and never touch a run's.
3. START or A opens: **New game, Continue, Gallery, Credits**.
4. Continue is dim until there is a save. Gallery opens its own menu.
5. How to play is offered at the first New game and from the pause menu.

## Gallery

| Page | Shows |
|---|---|
| Parts | Every part; undiscovered ones as a dark shape with `???` |
| Characters met | Each opponent faced: name, picture, one of their lines |
| Areas | Each ladder: locked, open or cleared |
| Progress | Percentage discovered, overall and for each page |

## The lasting record

One record per device, apart from run saves. It only grows: a new game, a lost run or an erased save
never takes anything out, and records from several saves combine by union. Erasing it is its own
grown-up action that asks twice.

- A part is **discovered** when it is faced or collected; collected parts also get a star.
- A character is **met** when their fight starts. An area is **open** or **cleared** as played.
- Percentage = discovered entries / all ordinary entries. Secrets are counted apart, shown as `?`
  until found, so 100% never gives them away.

## Unlocks

- Areas open in order: clearing one opens the next. The first is always open.
- Secret ladders open from triggers kept as data: collect every part of a brand or set, clear a
  ladder wearing a full set, clear all ordinary ladders, reach a percentage.
- Rewards: secret characters and alternate skin packs. Skins change looks only.

## Credits

Designer: Robert Dugger. Engineers: Claude & Devin.

## Fight stages

Fights happen in places, each with its own picture, in the spirit of classic arcade fighters. All
designs are original: no franchise stages, names or look-alikes.

| Ladder | Stages (the boss has the last) |
|---|---|
| Rust Yard | Crane Dock, Scrap Market, Junk Throne |
| Cold Storage | Freezer Dock, Icicle Vault, Frost Hall |
| Slag Row | Foundry Floor, Molten Bridge, The Big Forge |
| Secret ladders | their own stages |

- Drawn by code, 320 x 240 shown at 2x, from a script in the repository.
- Same ground line under the fighters on every stage; the middle stays calm and darker than the
  fighters so they read clearly. Words and boxes keep their places.
- The stage comes from the run seed and fight number, never the same twice in a row.
- A stage seen is part of the lasting record and shows on the Areas page.
- Later, with the animation timer: small moving details.

## Who builds what

| Part | Layer |
|---|---|
| Record, triggers, unlock rules, character list | rules (`games/chimera_scrapyard`) |
| Saving and loading files | host, one storage contract, aligned with the save envelope |
| Front, gallery pages, credits | screen and host |

## Order

1. Front picture, bots, the four-row menu, part gallery, credits.
2. Saving: Continue and the lasting record.
3. Discovery states, characters met, areas, percentage.
4. Sequential area unlocks.
5. Secret ladders, secret characters, skin packs.

Fight stages need no saving: they follow step 1 as their own release.

## Later

The same collection, parts and engine are meant to serve a rebuilt Mutant Battle Ball or Brawl.
Phone and tablet come through the web version, which needs touch controls and screen scaling.
