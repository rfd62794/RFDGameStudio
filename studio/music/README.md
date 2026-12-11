# studio.music: songs as data

Plain waves only: no samples, no audio library. The same song always renders the same bytes, so a song
can be reviewed in a diff and pinned by a test.

```
uv run python -m studio.music studio/music/songs/scrapyard_yard_theme.yaml out.wav --active wobble,clank
```

## A song

```yaml
rate: 22050            # samples a second
beat_seconds: 0.3
length_beats: 16
level: 26000           # loudest sample, 1 to 32767
voices:
  floor:  {wave: triangle, volume: 0.30}   # sine, square, pulse, triangle, noise
  wobble: {wave: square, volume: 0.12, wobble: 0.012}
  bell:   {wave: triangle, volume: 0.20, ring: true}
lines:
  bass: [["E2", 2], ["-", 2]]              # note and length in beats; "-" rests
score:
  - {at: 0, line: bass, voice: floor}
  - {at: 0, line: bass, voice: bell, when: clank}   # only when "clank" is active
```

- `when` lets a theme change with the game: pass the active names. Omit them to play everything.
- A `noise` voice plays a short brush for every note that is not a rest.
- Mistakes (unknown wave, voice, line or note) are refused by name.
- Put a game's songs with the game once it plays them; `songs/` holds the shared examples.

## Not yet

Playback on a device or in the browser. The web side already has `ts/src/engine/shared/sfx/` for short
effects; a player there or in the native hosts should read this same data.

## Authoring notes

- Note names accept sharps only (for example `F#3`). Flats such as `Bb4` raise a `SongError`; write the sharp equivalent (`A#4`).
- Songs are not normalised when they are quiet: the mix is only scaled down when it would clip. Set voice volumes with that in mind, so adding a "when" part later does not change the loudness of the parts already playing.
