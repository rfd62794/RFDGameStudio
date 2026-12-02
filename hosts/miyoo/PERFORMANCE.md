# Frame rate on the Miyoo Mini Plus

Goal: a steady 60 frames a second (16.7 ms a frame) with room for effects.

## Measuring

`run.log` gives each frame as `draw_us`, `present_us`, `copy_us` (writing the frame into the page) and `pan_us` (asking the driver to show it, which may wait for the display). On the device it also names the way of presenting in use (`present: neon`).

The bench applies a script, then draws the screen it leads to N times for each way of presenting, and quits. On the device, from the app folder:

```
./miyoo-host --root content --screens content/screens --seed 2 --script confirm --bench 600
```

With `--headless` it runs on a PC, writing into memory. Each line reads `bench <moving|still> <variant> fps F draw_us avg/max copy_us avg/max pan_us avg/max`. `moving` bobs the figures by a few pixels each frame; `still` draws the same frame.

| Variant | What it does |
|---|---|
| `pixel` | one volatile write per pixel: the host's first way, kept as the baseline |
| `rows` | each row turned round in a cached buffer, then copied whole |
| `direct` | each row turned round straight into the framebuffer: **what the app uses on a CPU without NEON** |
| `neon` | as `direct`, 16 pixels at a time with the CPU's vector unit: **what the app uses on the device** |
| `changed` | as `rows`, copying only rows that differ from what the page holds |
| `+thread` | drawing on one core while the other presents the frame before |

## Measuring the battle shots

A shot is a view with `shot` set (see the README's battle shots). From the app folder, once for each shot, with a script that reaches it:

```
./miyoo-host --root content --screens content/screens --sprites content/sprites --game chimera_scrapyard --seed 219 --script <script> --bench 600
```

Take `draw_us avg/max` from the `moving` and `still` lines of the variant the app uses. The limits to hold them to, from the battle view design (section 10), are 20,000 average and 40,000 slowest for the wide shot, 24,000 and 40,000 for the card and 28,000 and 40,000 for the impact frame. In a fight, `run.log` also gets `battle_load files N bytes B ms T` when pictures are decoded (500 ms at most to open a card) and `battle_mem held_bytes B rss_kb K` (48 MB resident at most). A figure over a limit is reported, not hidden by raising the limit. A PC run is not a device measurement.

## Device numbers, November 29, 2026

Mini Plus on stock firmware 202306282128, `ondemand` governor, the stock menu still running, 600 pixels a row by 480 rows turned round into `/dev/fb0`. Bench of 300 frames a variant on the Chimera Wilds screen (`--seed 2 --script confirm`), two runs, average `copy_us` of the four serial results (moving and still, both runs):

| Variant | copy, microseconds | range of the four |
|---|---|---|
| `neon` | 1899 | 1854 to 1981 |
| `pixel` | 3343 | 3283 to 3400 |
| `direct` | 3392 | 3359 to 3427 |
| `rows` (the app's way until this change) | 4156 | 4114 to 4200 |
| `changed` | 6883 | 6738 to 7027 |

In the app, where one frame follows a button press and the CPU may be clocked down, the median `copy_us` went from about 5900 (`rows`, 15 frames) to about 2060 (`neon`, 28 frames).

Frames a second in the bench did not change in a way the runs can show: 54 to 56 for every serial variant but `changed`, because drawing takes about 10 ms and the pan waits for the display. With a second core presenting (`neon+thread`) it was 58 to 59. The app does not use the thread.

The copy is checked pixel for pixel: `build.ps1 -Test` runs its tests as built for the device's CPU under an emulator, the same test binary passed on the device, and a screen capture of the running app matched a headless render of the same seed and buttons in every pixel.

## PC numbers, November 28, 2026

These were taken before `neon` was added.

Release build in the build container on the laptop, median of three runs of 600 frames, moving figures, microseconds on average. The PC writes into ordinary cached memory and never waits for a display, so **these do not predict the device**; they show that the code works and what drawing costs relative to copying.

| Screen | Variant | fps | draw | copy |
|---|---|---|---|---|
| Labelled chimera | pixel | 902 | 939 | 168 |
| | rows | 861 | 925 | 234 |
| | direct | 1045 | 833 | 129 |
| | changed | 904 | 829 | 274 |
| | rows+thread | 1121 | 863 | 226 |
| Battle | pixel | 580 | 1569 | 153 |
| | rows | 574 | 1538 | 202 |
| | direct | 525 | 1727 | 176 |
| | changed | 526 | 1614 | 286 |
| | rows+thread | 614 | 1595 | 258 |

On the PC, copying is a small part of a frame and the copy variants differ by about as much as run-to-run noise; `rows` is not faster there. A second core gained 7 to 30 per cent. The device's framebuffer is not ordinary cached memory, so the device bench above settles the choice of copy. `rows` and `changed` did not measure faster there and are candidates for removal; the app uses neither.

## The 2D engine (`mi_gfx`), not used

The device has `/dev/mi_gfx` and a vendor library that could blit and rotate a frame without the CPU. Using it would need the following. None of this has been tried or checked against the device; it is from knowledge of the SigmaStar SDK and must be verified.

- **Headers:** the vendor SDK's `mi_common.h`, `mi_sys.h`, `mi_sys_datatype.h`, `mi_gfx.h` and `mi_gfx_datatype.h`.
- **Licence:** these are SigmaStar's, with no open licence known to us. Community toolchains carry copies, which does not grant the right to put them, or bindings derived from them, in this MIT repository. That has to be cleared first.
- **Libraries:** `libmi_gfx.so` and `libmi_sys.so`, on the device under `/config/lib`. The host is a static binary, and loading a shared library from a static glibc program is not reliable, so it would need a dynamically linked build with a C library matching the device's.
- **Calls:** `MI_SYS_Init`, `MI_GFX_Open`; a physically contiguous source buffer from `MI_SYS_MMA_Alloc`, mapped with `MI_SYS_Mmap` and flushed with `MI_SYS_FlushInvCache` before each blit; the framebuffer's physical address from `FBIOGET_FSCREENINFO`; `MI_GFX_BitBlit` from the buffer to the next page with a 180 degree rotation; `MI_GFX_WaitAllDone`; and at the end `MI_SYS_Munmap`, `MI_SYS_MMA_Free`, `MI_GFX_Close`, `MI_SYS_Exit`.

## Next candidates

Drawing is the larger cost the CPU controls: clearing and filling go pixel by pixel with a bounds check each, and each figure layer is blended through a per-pixel call. Filling whole rows and a fast path for plain layers are the cheapest next steps, to be measured the same way.
