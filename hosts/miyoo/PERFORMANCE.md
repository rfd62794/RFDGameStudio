# Frame rate on the Miyoo Mini Plus

Goal: a steady 60 frames a second (16.7 ms a frame) with room for effects.

## Measuring

`run.log` gives each frame as `draw_us`, `present_us`, `copy_us` (writing the frame into the page) and `pan_us` (asking the driver to show it, which may wait for the display).

The bench applies a script, then draws the screen it leads to N times for each way of presenting, and quits. On the device, from the app folder:

```
./miyoo-host --root content --screens content/screens --seed 2 --script confirm --bench 600
```

With `--headless` it runs on a PC, writing into memory. Each line reads `bench <moving|still> <variant> fps F draw_us avg/max copy_us avg/max pan_us avg/max`. `moving` bobs the figures by a few pixels each frame; `still` draws the same frame.

| Variant | What it does |
|---|---|
| `pixel` | one volatile write per pixel: the host's first way, kept as the baseline |
| `rows` | each row turned round in a cached buffer, then copied whole: **what the app uses** |
| `direct` | each row turned round straight into the framebuffer |
| `changed` | as `rows`, copying only rows that differ from what the page holds |
| `+thread` | drawing on one core while the other presents the frame before |

## PC numbers, November 28, 2026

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

On the PC, copying is a small part of a frame and the copy variants differ by about as much as run-to-run noise; `rows` is not faster there. A second core gained 7 to 30 per cent. The device's framebuffer is not ordinary cached memory, so the choice of copy, the thread and the changed-rows idea are to be settled by the device bench; what does not measure faster there should be removed. The app does not use the thread or `changed`.

## The 2D engine (`mi_gfx`), not used

The device has `/dev/mi_gfx` and a vendor library that could blit and rotate a frame without the CPU. Using it would need the following. None of this has been tried or checked against the device; it is from knowledge of the SigmaStar SDK and must be verified.

- **Headers:** the vendor SDK's `mi_common.h`, `mi_sys.h`, `mi_sys_datatype.h`, `mi_gfx.h` and `mi_gfx_datatype.h`.
- **Licence:** these are SigmaStar's, with no open licence known to us. Community toolchains carry copies, which does not grant the right to put them, or bindings derived from them, in this MIT repository. That has to be cleared first.
- **Libraries:** `libmi_gfx.so` and `libmi_sys.so`, on the device under `/config/lib`. The host is a static binary, and loading a shared library from a static glibc program is not reliable, so it would need a dynamically linked build with a C library matching the device's.
- **Calls:** `MI_SYS_Init`, `MI_GFX_Open`; a physically contiguous source buffer from `MI_SYS_MMA_Alloc`, mapped with `MI_SYS_Mmap` and flushed with `MI_SYS_FlushInvCache` before each blit; the framebuffer's physical address from `FBIOGET_FSCREENINFO`; `MI_GFX_BitBlit` from the buffer to the next page with a 180 degree rotation; `MI_GFX_WaitAllDone`; and at the end `MI_SYS_Munmap`, `MI_SYS_MMA_Free`, `MI_GFX_Close`, `MI_SYS_Exit`.

## Next candidates

Drawing is the larger cost the CPU controls: clearing and filling go pixel by pixel with a bounds check each, and each figure layer is blended through a per-pixel call. Filling whole rows and a fast path for plain layers are the cheapest next steps, to be measured the same way.
