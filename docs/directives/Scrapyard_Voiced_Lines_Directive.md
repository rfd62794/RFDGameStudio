# Scrapyard voiced lines: shared TTS baker, one-file atlas contract and a quiet spike (Size M, Slice 1 first)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Draft |
| Assigned to | devin |
| Model | swe-2-1-high |
| Branch | - |
| Base branch | main |
| Base commit | 8c1efff056087297600b9a2303ffda449f68e376 |
| Depends on | Scrapyard_Dialogue_Focus_Directive.md, Scrapyard_Dialogue_Selector_And_Speech_Pages_Directive.md |

**Status log**
- 2026-12-02 · antigravity · none → Draft — owner wish: speech lines spoken aloud by two cute-and-spooky voices, built offline and played on the handheld and the PC. Design from the laptop overseer; not queued
<!-- queue:end -->

**Base:** a builder branches from `main` after the picture-story stack (#327) and the dialogue selector files (`games/chimera_scrapyard/dialogue.lua`, `dialogue.yaml`, `talks.lua`, `scripts/scrapyard_dialogue.py`) are on it. Both are. If `dialogue_pages` is missing from `games/chimera_scrapyard/dialogue.lua`, STOP and write why.

**Depends on:** #327 (on `main`). **Sequencing order (one builder per file area in `hosts/miyoo/screens/chimera_scrapyard.lua`, never two at once):** Slice 2 (#339) -> BV3/BV4 -> Dialogue focus (#338) -> Hold-A -> Voiced lines. Hold-A runs with a silent manifest (no voiced duration) until Voiced lines land. If another builder holds `hosts/miyoo/screens/chimera_scrapyard.lua`, STOP and report. **Overlap:** `Scrapyard_Dialogue_Focus_Directive.md` (#338) reserved the optional per-line `voice: <id>` and `autoplay: <true|false>` fields and made the generator pass them through unused; this directive keeps per-line `voice: <id>` as a scalar and gives it meaning without re-planning the pass-through. `Scrapyard_Hold_A_Autoplay_Directive.md` <!-- new: docs/directives/Scrapyard_Hold_A_Autoplay_Directive.md --> reads the audio manifest (`dur_ms`) once Voiced lines land.

**Read first:** `AGENTS.md`, `docs/adr/ADR-025-shared-core-many-hosts.md`, `docs/adr/ADR-026-open-source-asset-policy.md`, `docs/adr/ADR-037-reuse-first-studio-standard.md`, `docs/superpowers/specs/2026-12-01-shared-visual-components-plan.md` (PR #325: bake tool, content-hash cache, host profile, budget report, no new repository), `docs/assets/third-party.yaml`, `tests/test_third_party_assets.py`, `games/chimera_scrapyard/dialogue.yaml`, `scripts/scrapyard_dialogue.py`, `games/chimera_scrapyard/talks.lua`, `hosts/miyoo/sprites/approved.json`, `hosts/miyoo/README.md`, `hosts/miyoo/PERFORMANCE.md`, `hosts/miyoo/Dockerfile`, `hosts/miyoo/scripts/music_sketch.py`, `hosts/core/src/runner.rs`, `hosts/core/src/host.rs`.

## 1. Why this exists

Owner wish: the picture story and the fights should talk. `games/chimera_scrapyard/dialogue.yaml` holds 570 lines and 12,830 characters, about 15 minutes of speech. The handheld has no audio path in `hosts/core` today (`hosts/miyoo/scripts/music_sketch.py` makes a sketch file offline only), a hard static-binary rule, and a new-asset disk budget of about 5 MB, while the sprites already use about 6.36 MiB in 531 files on a FAT32 card where hundreds of small file opens are slow.

So this is a contract first and a bake second. The studio already planned one bake tool, a content-hash cache and a host profile (PR #325, C8). Speech is the second user of that plan, so the packing format is shared, not invented for audio.

**Recommendation:** build Slice 1 (the spike, section 3.7) alone and stop. It proves the voices sound right, the size fits, and the manifest works, with a fake renderer in CI. Slices 2 to 4 are written down so the contract is fixed, but are queued only after the owner has listened to Slice 1 and a quiet live device test has passed.

## 2. Scope

1. `studio/tts/` <!-- new: studio/tts --> Python package: providers, hash cache, baker, atlas packer <!-- new: studio/tts/__init__.py --> <!-- new: studio/tts/providers.py --> <!-- new: studio/tts/cache.py --> <!-- new: studio/tts/bake.py --> <!-- new: studio/tts/atlas.py -->
2. `tests/test_tts_bake.py` and `tests/test_tts_atlas.py` <!-- new: tests/test_tts_bake.py --> <!-- new: tests/test_tts_atlas.py -->
3. `games/chimera_scrapyard/dialogue.yaml` and `scripts/scrapyard_dialogue.py` (top-level `voices:` settings table, speaker-to-voice-id mapping under `people:`, and scalar per-line `voice: <id>` override, section 3.5), `games/chimera_scrapyard/talks.lua` (regenerated with the script)
4. `hosts/core/src/audio.rs` (the sink trait, the atlas reader and the silent fallback) <!-- new: hosts/core/src/audio.rs --> and its one `mod` line in `hosts/core/src/lib.rs`
5. `hosts/miyoo/src/device.rs` and `hosts/pc/Cargo.toml` (the two sinks, Slice 3 only)
6. `hosts/miyoo/README.md` and `docs/assets/third-party.yaml` (record the full dependency chain — model, inference runtime, and phonemiser — with exact SPDX licences)

## 3. The work

### 3.1 Where the code lives (no new repository)

The offline baker, the provider adapters and the cache live in `studio/tts/` inside this repository. The earlier `RFD_TTS` design is folded in here by PR #325's no-new-repository rule. Extraction order, if a second studio project later needs it: the adapter interface first, then the baker; never a rewrite. The same rule covers `RFD_YT_Engine`: it consumes the adapter, it does not fork it.

### 3.2 Providers and licences (ADR-026 and ADR-037)

Reuse first, permissive only. Checked for this directive: the studio (nothing for speech), then open source. Allowed: MIT, Apache-2.0, CC0-1.0, BSD-2-Clause, BSD-3-Clause, ISC, Unlicense, 0BSD, Zlib, CC-BY (credit recorded). Never: GPL, AGPL, LGPL, share-alike or non-commercial terms. That explicitly rules out the GPL-licensed Piper, the LGPL-licensed `edge-tts`, **`espeak-ng` (GPL-3.0)**, the GPL-3.0 `phonemizer` wrapper, and any voice that clones a real person.

Record the **full dependency chain** (model weights, inference runtime, and phonemiser/G2P) with exact SPDX licences in `docs/assets/third-party.yaml` — never only the model weights:

| Layer / Adapter | Component & Role | Licence (SPDX) | Runs in CI |
|---|---|---|---|
| `KokoroProvider` — weights | primary offline model; Kokoro-82M, dev machine only | `Apache-2.0` (verify on source page) | no (model not downloaded in CI) |
| `KokoroProvider` — runtime | inference runtime (e.g. `onnxruntime` `MIT` or `torch` `BSD-3-Clause`) | **UNVERIFIED** until pinned on dev machine | no |
| `KokoroProvider` — phonemiser/G2P | grapheme-to-phoneme front-end (`espeak-ng` GPL-3.0 and GPL `phonemizer` are **EXCLUDED** under ADR-026) | **UNVERIFIED** — see note below | no |
| `FakeProvider` | deterministic tone-and-silence renderer whose length follows the text length | own code | yes (every test) |
| `SapiProvider` | optional, dev-only, Windows speech for a quick listen | OS component, never shipped or baked into a release | no |

**Kokoro phonemiser caveat (ADR-026):** standard Kokoro-82M Python pipelines (`misaki` / `phonemizer`) often fall back to `espeak-ng` (GPL-3.0) for out-of-vocabulary words. Under ADR-026, `espeak-ng` is **strictly excluded** and must never be installed or invoked by the baker. Before any real `KokoroProvider` bake on the dev machine, the controller must either verify a permissive-only phonemiser path with `espeak-ng` absent/disabled (for example `misaki` Apache-2.0 configured with `fallback=None` plus a permissive lexicon/G2P such as CMUdict or `g2p_en` Apache-2.0 — exact Kokoro compatibility and transitive licences are **UNVERIFIED** in this repo until checked on each project's own page and tested offline with `espeak-ng` absent) or switch the offline primary provider to an alternative model with a fully permissive dependency chain.

All three adapters implement one small interface (`render(text, voice, settings) -> samples, sample_rate`). A builder does not download a model: the Kokoro adapter is written and unit-tested against the interface, and the controller runs the real bake on a dev machine only after verifying the full permissive chain. Record every adopted component's licence entry in `docs/assets/third-party.yaml` (path, source URL, licence id, version, date) in the same change; `tests/test_third_party_assets.py` must stay green. Voices are made-up characters. No real person's voice is sampled, cloned or imitated, and no franchise, film or game name appears in any voice name, id, comment or test.

### 3.3 Hash cache

Every rendered line is cached by one content hash of: provider id, model and voice id, the full settings (speed, pitch shift, formant shift, sample rate), the exact text, and the host profile name. Same inputs, same file, no re-render; a changed word re-renders only that line. The cache folder is git-ignored scratch; only the packed output and its manifest are ever committed. The hash and the manifest are deterministic: two runs on the same cache give byte-identical output.

### 3.4 Unified Atlas Contract (audio and sprites share it)

One contract for any asset class that is many small things on a slow card: one packed file plus one manifest. The host opens the file once and seeks; it never opens hundreds of small files on FAT32.

```
atlas.bin     one packed file (audio: the encoded clips back to back; sprites: the frames back to back)
atlas.json    {"version": 1, "kind": "audio" | "sprite", "profile": "<host profile>",
               "entries": [{"id": "<stable id>", "offset_bytes": 0, "length_bytes": 0,
                            "offset_ms": 0, "dur_ms": 0, "...kind fields...": 0}]}
```

- Audio entries carry `offset_bytes`, `length_bytes`, `dur_ms`, `sample_rate`, `codec`. The id is the dialogue line id plus the page index, so ids never change when words change.
- Sprite entries keep their own fields (width, height, pivot) beside the same four. The existing approved-picture gate (`hosts/miyoo/sprites/approved.json`) is unchanged and not rewritten here; this directive only fixes the shared shape so the PR #325 bake tool and this packer read one format. Packing sprites is NOT part of this directive.
- `offset_ms` is the start time when entries are one continuous timeline (a streamed clip run); it is 0 for random-access entries. Hosts use `offset_bytes` to seek.
- The packed file and its manifest are read by the baker, the generator (`scripts/scrapyard_dialogue.py` records the duration for the autoplay directive), the PC sink and the handheld sink. A missing entry is not an error (section 3.6).
- One home per file: the Python packer in `studio/tts/atlas.py`, the Rust reader in `hosts/core/src/audio.rs`. The reader and the packer share a byte-level test fixture so the two cannot drift.

### 3.5 Data: `voices:` table, speaker mapping, and scalar per-line `voice: <id>`

The file stays the single source of words. To match #338's reserved scalar per-line `voice: <id>` field:

- A top-level `voices:` table in `games/chimera_scrapyard/dialogue.yaml`, keyed by voice id, holds the per-voice settings (`speed`, `pitch_shift`, `formant_shift`):

```yaml
voices:
  cute: {speed: 1.05, pitch_shift: 2.0, formant_shift: 1.0}
  spooky: {speed: 0.92, pitch_shift: -2.0, formant_shift: -1.0}
```

- Speaker-to-voice-id mapping lives separately on each speaker entry under `people:` as a scalar `voice: <id>` (for example `wobble: {name: Wobble, chapter: 1, voice: spooky}`).
- Per-line `voice: <id>` on talk rows stays a scalar voice id matching #338's reserved pass-through: a row may override its speaker's voice id by naming a key from `voices:`.

The generator validates that every referenced voice id exists in `voices:` and compiles the speaker voice mapping and scalar per-line `voice: <id>` into `talks.lua` beside the existing fields (while the baker reads `voices:` for the render settings). Omitting `voice:` means silent text, exactly as today. No new story text from builders; ids never change.

Two voices only for the spike, `cute` and `spooky`, made from one model by settings (pitch, speed, formant) so the budget stays small.

### 3.6 Consumers and the silent fallback

- `hosts/core/src/audio.rs`: a `Sink` trait (`play(entry)`, `stop()`, `busy()`), the atlas reader, and `NullSink`. A page asks the host to play its entry; if the atlas, the entry or the sink is missing, nothing plays and nothing fails. The text path is identical with or without audio: the game never waits for sound unless autoplay (the other directive) asks for the duration.
- PC sink: plays through the desktop sound device (a permissive crate, recorded under ADR-026/037, or the standard library's own file path if none is needed) in `hosts/pc/`.
- Handheld sink: opens the audio device once, reads from the one packed file, never from a per-line file. See 3.8 for what must be proved before it is trusted.
- Audio is muted by default in every automated test and in the headless runs. No test ever opens a real sound device.

### 3.7 Slice 1: the spike (build this first, then stop)

- 5 real lines from `dialogue.yaml` (picked by the builder, listed in the report, no edits to the words), 2 voices (`cute` and `spooky`), settings differ only by pitch, speed and formant.
- Bake with `FakeProvider` in CI (the tests); the controller runs `KokoroProvider` on a dev machine and listens on the PC.
- Packer writes the packed file and its manifest for those 5 lines into `.devin-scratch/` (not committed) in the section 3.4 shape. The report states the byte size, bytes per second of speech, and the extrapolated size for all 570 lines in the default codec (and any measured alternatives).
- **Codec default: IMA-ADPCM.** IMA-ADPCM is the default codec because `hosts/core/src/audio.rs` can decode it directly with **no new crate** and zero static-linking risk on the Miyoo binary. Measure IMA-ADPCM against the 5 MB new-asset budget for about 15 minutes of speech (roughly 45 kbit/s at most, with the existing assets still counted). Ogg Vorbis and Opus may also be measured in the report if an allowed encoder is already present (do not install one), but **Opus and Ogg Vorbis decoding on the static Miyoo binary (`+crt-static`, offline) is UNVERIFIED for the device** and cannot replace IMA-ADPCM until a permissive crate (ADR-026) is proved to link statically offline.
- `hosts/core` gets only the reader, the trait and `NullSink`. The silent fallback has a test: remove the atlas, the screen behaves as before.
- No audible test. The tests use the fake renderer and compare bytes and numbers only.

### 3.8 Slice 2 to 4 (not for this run; fixed here so the contract stays stable)

- Slice 2: bake all 570 lines in the default codec (IMA-ADPCM, or an alternative only if verified statically for the device); budget report; manifest checked in.
- Slice 3: PC sink, then handheld sink. Before any full bake is trusted on the device, a human proves hardware playback with one quiet clip through the device's audio server FIFO path or the ALSA playback device (`pcm1p`) — both paths are **UNVERIFIED in this repo** (confirm against the `RFD_Device_Deck` inventory before Slice 3) — at low volume, in daylight hours, by the controller on the Tower. The builder never does this. Claim no device until the proof is recorded.
- Slice 4: per-screen playback hooks (the screen asks the host for the entry of the shown page), and the duration exposed for autoplay.
- The Miyoo binary stays static (`+crt-static` as in `hosts/miyoo/Dockerfile`). IMA-ADPCM needs no new crate; any alternative audio library (such as Opus or Vorbis, currently **UNVERIFIED** for the device) must link statically and offline — if it cannot, STOP and write why.

## 4. What NOT to do

No GPL, AGPL or LGPL code or model (no Piper, no `edge-tts`, no `espeak-ng`, no GPL `phonemizer`). No real-person voice, clone or sample. No franchise, film or game name anywhere. No network, model download or install by the builder. No audible test, no audio at night, no real sound device in any automated test. No change to `logic.lua`, the selector's picking rules, the save format, `engine/`, `ts/` or Chimera Wilds frames. No sprite packing in this directive. No edit of `hosts/miyoo/screens/chimera_scrapyard.lua` in Slice 1. No new story text. Do not implement autoplay; it is a sibling directive. Do not exceed the 5 MB new-asset budget; report instead.

## 5. Verification

```
uv run pytest -q tests/test_tts_bake.py tests/test_tts_atlas.py tests/test_chimera_scrapyard_dialogue.py tests/test_third_party_assets.py
uv run pytest -q -s tests/test_tts_bake.py -k test_spike_report_states_size_and_extrapolation
cargo test --offline --manifest-path hosts/core/Cargo.toml
cargo test --offline --manifest-path hosts/pc/Cargo.toml
uv run pytest -q -m "not e2e and not slow"
git status --short -- engine ts games/chimera_scrapyard/logic.lua
```

Expected: 0 failed, nothing skipped; the spike-report pytest test prints a size and manifest report with no audio played; the last command prints nothing. Cargo missing: STOP and report. The device build and every live listening or hardware test is run by the controller, not the builder.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
- Read nothing outside the worktree. Do not search for a missing file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- Scratch only in `.devin-scratch/`. Public repository: no secrets, private names, device addresses or machine paths.
- Do not weaken a test. Claim no device. Status row: Review only when every box below is met.

## 7. Completion criteria

- [ ] Providers behind one interface; `FakeProvider` is deterministic and its length follows the text <!-- test: tests/test_tts_bake.py::test_fake_provider_is_deterministic_and_scales_with_text -->
- [ ] Hash cache key covers provider, model and voice, settings, text and host profile <!-- test: tests/test_tts_bake.py::test_cache_key_changes_with_every_input -->
- [ ] Same inputs give byte-identical atlas and manifest <!-- test: tests/test_tts_atlas.py::test_atlas_is_byte_identical_across_runs -->
- [ ] Manifest entries have offset and length in bytes and duration in ms, and seeking one entry reads only its bytes <!-- test: tests/test_tts_atlas.py::test_entries_seek_once_into_one_file -->
- [ ] Only permissive licences accepted; the full dependency chain (model, runtime, phonemiser; `espeak-ng` excluded) is recorded or marked UNVERIFIED in the third-party manifest <!-- test: tests/test_third_party_assets.py -->
- [ ] Top-level `voices:` table, speaker-to-voice-id mapping under `people:`, and scalar per-line `voice: <id>` compile into `talks.lua`; no `voice:` leaves the text path as before <!-- test: tests/test_chimera_scrapyard_dialogue.py::test_voice_field_compiles_and_is_optional -->
- [ ] Missing atlas, entry or sink is silent and never an error <!-- test: tests/test_tts_atlas.py::test_missing_audio_falls_back_to_silence -->
- [ ] Spike report: 5 lines, 2 voices, IMA-ADPCM default size, bytes per second, extrapolated size for 570 lines (plus any measured alternatives) against the 5 MB budget <!-- test: tests/test_tts_bake.py::test_spike_report_states_size_and_extrapolation -->
- [ ] No test opens a real sound device <!-- test: tests/test_tts_bake.py::test_tests_never_open_a_sound_device -->
- [ ] Existing dialogue and screen tests unchanged and green; Chimera Wilds frames unchanged

## Report

Test tails; the 5 line ids and the 2 voice settings; atlas size, bytes per second of speech, and the 570-line extrapolation for the IMA-ADPCM default (and any measured alternatives) against the 5 MB budget; whether the static link held (`+crt-static`, `--offline`); anything unclear about the shared sprite shape for the PR #325 bake tool. Controller afterwards: verify the full permissive Kokoro dependency chain (no `espeak-ng`), listen on the PC, run the quiet live handheld test on the device's audio path (audioserver FIFO or `pcm1p`, UNVERIFIED in this repo — confirm against `RFD_Device_Deck` inventory first), review, merge, then queue Slice 2.
