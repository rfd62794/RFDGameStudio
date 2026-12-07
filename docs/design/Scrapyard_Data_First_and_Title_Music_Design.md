# Data first, and the title music

Approved direction, 2026-11-29. Extends the four-file contract (ADR-006) and the shared core (ADR-025).

## 1. The core is YAML and Lua

**Content and tuning are YAML. Rules are small, pure Lua that reads it. Hosts only draw, play and read
buttons.** The same core then runs, or can be generated, for the handheld, PC, web, phone and tablet.

- New content goes into data first. Code is for behaviour that data cannot say.
- Data is checked when loaded and by tests: unknown ids, over-long lines and missing pieces fail by name.
- Ids never change; names shown to the player can.
- Generated forms (Lua tables, TypeScript types, baked frames, sound) are built from the data and never
  edited by hand.
- A screen carries layout and flow, not words or numbers.

## 2. What moves

| Data file | Holds | Today |
|---|---|---|
| `data.yaml` | parts, moves, areas, variants | already data |
| `characters.yaml` | cast, purposes, bodies, rotation | lines and names in the screen's Lua |
| `dialogue.yaml` | exchanges, situations | in the screen's Lua |
| `text.yaml` | menus, how to play, credits | in the screen's Lua |
| `events.yaml` | events between fights | design only |
| `lost_things.yaml` | items and conditions | design only |
| `map.yaml` | roads, areas, hidden places, map positions | positions in a Python script |
| `music/*.yaml` | songs and their parts | shared tool ready (`studio/music`) |

Each moves with the release that first needs to change it; no rewrite on its own.

## Sound and music are data

All sound is editable YAML: songs (`studio/music`, done) and sound effects (tones, sweeps, noise
bursts), for every Studio game. The shape of the Studio's web effects (`ts/src/engine/shared/sfx/`)
is the starting point; their TypeScript tables become generated from YAML without changing how they
sound. Handheld and web read the same files.

## 3. Title music

- The approved first sketch (`studio/music/songs/scrapyard_first_sketch.yaml`) is the title screen music,
  on a loop.
- Later each freed character adds a layer to the Yard theme; layers are written one at a time.
- First release: the package renders the song to a sound file; a view field names the music; the host
  loops it on the title and stops it elsewhere. Volume and off belong in Settings.
- The handheld has a sound device and sound libraries (seen 2026-11-29); playback from our program is not
  yet proven. Prove it with a short quiet test while a person is listening.
