# studio.music: songs as data

Plain waves only: no samples, no audio library. The same song always renders the same bytes, so a song
can be reviewed in a diff and pinned by a test.

```
uv run python -m studio.music studio/music/songs/scrapyard_yard_theme.yaml out.wav --active wobble,clank
```

## A song

```yaml
schema: studio.song@1.0   # required (ADR-029)
rate: 22050            # samples a second
beat_seconds: 0.3
length_beats: 16
level: 26000           # sample value for a full-scale mix, 1 to 32767; quiet mixes are not raised
voices:
  floor:  {wave: triangle, volume: 0.30}   # sine, square, pulse, triangle, noise
  wobble: {wave: square, volume: 0.12, wobble: 0.012}
  bell:   {wave: triangle, volume: 0.20, ring: true}
lines:
  bass: [["E2", 2], ["-", 2]]              # note and length in beats; "-" rests
score:
  - {at: 0, line: bass, voice: floor}
  - {at: 0, line: bass, voice: bell, player: clank}   # only when "clank" is active
```

- `player` lets a theme change with the game: pass the active names. Omit them to play everything.
  (It is not called `when`: ADR-029 keeps `when`/`then` for rules, and a song holds no logic.)
- A `noise` voice plays a short brush for every note that is not a rest.
- Mistakes (unknown key, wave, voice, line or note, or a missing or newer `schema:`) are refused by
  name when the song loads.

## Hard and soft words (ADR-029)

| Hard: the code decides on these | Soft: used only as values |
|---|---|
| `schema`, every key name | `rate`, `beat_seconds`, `length_beats`, `level` |
| voice and line names, and `voice`/`line` in the score | `volume`, `wobble`, `ring` |
| `wave` (`sine`, `square`, `pulse`, `triangle`, `noise`) | notes and lengths in a line |
| `player` names | `at` |

`studio.song@1.0` is read by code that knows `1.0`; a file with a newer minor or another major is
refused. A minor version only adds words.
- Put a game's songs with the game once it plays them; `songs/` holds the shared examples.

## Not yet

Playback on a device or in the browser. The web side already has `ts/src/engine/shared/sfx/` for short
effects; a player there or in the native hosts should read this same data.

## Authoring notes

- Note names accept sharps only (for example `F#3`). Flats such as `Bb4` raise a `SongError`; write the sharp equivalent (`A#4`).
- Songs are not normalised when they are quiet: the mix is only scaled down when it would clip. Set voice volumes with that in mind, so adding a "player" part later does not change the loudness of the parts already playing.
