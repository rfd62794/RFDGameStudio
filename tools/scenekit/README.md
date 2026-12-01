# scene-kit

`tools/scenekit` turns scene and art data into stills, animated previews and host-frame review GIFs. It is a shared preview tool, not a game host: the renderer knows generic ordered shape kinds, measured speech boxes, figure assembly, fight chrome and frame ordering, while the game-specific values live in YAML.

The Scrapyard data file is [`data/scrapyard_art.yaml`](data/scrapyard_art.yaml). Its `export` output reproduces `docs/design/scrapyard_mvp/art/` checksum-for-checksum. [`data/example_backdrop.yaml`](data/example_backdrop.yaml) is a YAML-only example backdrop and is deliberately not part of any game.

Pillow is intentionally not a project dependency. Supply it on each command with `--with pillow==11.3.0`; PyYAML is already a project dependency.

## Commands

From the repository root, in Bash:

```bash
export PYTHONPATH=tools

uv run --with pillow==11.3.0 python -m scenekit storyboard docs/design/scrapyard_mvp/scenes.yaml \
  --sprites hosts/miyoo/sprites --out .devin-scratch/scenekit/storyboard

uv run --with pillow==11.3.0 python -m scenekit gif docs/design/scrapyard_mvp/scenes.yaml \
  --scene meet_clank --sprites hosts/miyoo/sprites --out .devin-scratch/scenekit/meet-clank.gif

uv run --with pillow==11.3.0 python -m scenekit gif docs/design/scrapyard_mvp/scenes.yaml \
  --scene clank --sprites hosts/miyoo/sprites --out .devin-scratch/scenekit/clank-fight.gif

uv run --with pillow==11.3.0 python -m scenekit export \
  --sprites hosts/miyoo/sprites --out .devin-scratch/scenekit/art

uv run --with pillow==11.3.0 python -m scenekit frames <host-frame-dir> \
  --out .devin-scratch/scenekit/host-frames.gif
```

The same commands in PowerShell differ only in the environment line:

```powershell
$env:PYTHONPATH = "tools"
uv run --with pillow==11.3.0 python -m scenekit storyboard docs/design/scrapyard_mvp/scenes.yaml --sprites hosts/miyoo/sprites --out .devin-scratch/scenekit/storyboard
uv run --with pillow==11.3.0 python -m scenekit gif docs/design/scrapyard_mvp/scenes.yaml --scene meet_clank --sprites hosts/miyoo/sprites --out .devin-scratch/scenekit/meet-clank.gif
uv run --with pillow==11.3.0 python -m scenekit gif docs/design/scrapyard_mvp/scenes.yaml --scene clank --sprites hosts/miyoo/sprites --out .devin-scratch/scenekit/clank-fight.gif
uv run --with pillow==11.3.0 python -m scenekit export --sprites hosts/miyoo/sprites --out .devin-scratch/scenekit/art
uv run --with pillow==11.3.0 python -m scenekit frames <host-frame-dir> --out .devin-scratch/scenekit/host-frames.gif
```

Optional `--art` and `--theme` arguments on `storyboard`, `gif` and `export` select different data files.

## What each command writes

- `storyboard`: one PNG per scene text box plus `contact-sheet.png`.
- `gif`: a typed-text scene GIF when `--scene` names a scene, or a fight-motion GIF when it names a fight.
- `export`: backdrop PNGs, cropped prop PNGs, `props/props.json` and `checksums.json`.
- `frames`: one GIF from real host frames, ordered as `anim-NN-K.png` before `step-NN.png` for each step.

## Fast loop

1. Edit `scenes.yaml` or the art YAML, then rerun `storyboard` or `gif` above; the preview is only shape composition and should finish in seconds.
2. When the preview is right, run the real host headless with `--frames <host-frame-dir>` (for the Miyoo host see [`../../hosts/miyoo/README.md`](../../hosts/miyoo/README.md)) and join the result with `scenekit frames`.
3. Package and install with the host's own packaging path. Device sync/install automation is the next scene-kit slice, not part of this one.

## Test

```bash
uv run --with pillow==11.3.0 pytest tests/test_scenekit.py
```

The tests cover checksum reproduction, every storyboard box, a fight card and animation, clear unknown actor/part/prop errors, host-frame ordering and the YAML-only example backdrop.
