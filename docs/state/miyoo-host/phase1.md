# Miyoo host, phase 1: device proof

**Date:** 2026-11-28, about 19:18 local time.
**Device:** Miyoo Mini Plus, model MY354, stock firmware 202306282128 (Robert's reference device).
**Game:** `games/chimera_wilds` through `hosts/miyoo/`.
**Proof rule:** ADR-028 (an automated framebuffer capture and the run log replace the hand photo).
**Verified by:** the controller session (Claude), which drove the device.

**Input method:** every button press was injected by software, as input events written on the device. No button was pressed by hand, so the physical buttons are not proven.

## Results

| Check | Result |
|---|---|
| Listed under Apps | Yes, after a device restart |
| D-pad | Down moves focus; Up returns it. The frames before Down and after Up are identical |
| A | Plays a turn |
| START and MENU | Each opens the same menu; the two frames are identical |
| B | Closes the menu; the frame is identical to the one before the menu opened |
| Quit | Down then A in the menu returns control to the stock firmware; the log ends `exit 0` |
| Frame time | 18 frames, average 19649 us, maximum 27580 us (draw plus present) |
| `games/` and `engine/` | Unchanged: `git diff --exit-code 33322f21 -- games engine` exits 0 |

## Evidence

| File | What it is |
|---|---|
| `01-start.png` | Framebuffer capture at the start of the checked sequence. The record already reads 3W 1L, from turns played earlier in the same run |
| `contact-sheet.png` | The captures of the sequence side by side. The last tile is a frame from a screen recording of the app |
| `run.log` | The app's own log from the device |

Frame hashes (MD5 of the captured PNG files). Only the first is committed on its own; the others appear in the contact sheet.

| Capture | MD5 |
|---|---|
| `01-start` | `5b5fac00c145bd6f17d83b83ebf245e5` |
| `02-after-down` | `2141d256ddf45d59053ed397d627ff4e` |
| `03-after-up` | `5b5fac00c145bd6f17d83b83ebf245e5` |
| `04-after-a` | `6804ed77bd17e8acba8bcc7f22b802d6` |
| `05-menu-open` | `fe469b2ed15eecfc75c2f6754d7cf11a` |
| `06-menu-closed` | `6804ed77bd17e8acba8bcc7f22b802d6` |
| `07-after-menu-button` | `fe469b2ed15eecfc75c2f6754d7cf11a` |

## Limits

- A framebuffer capture shows what the software wrote. It does not show the physical panel.
- No capture of the stock menu is committed. The one capture saved after quitting shows a stock firmware charging screen, with no error panel; it does not show the menu list.
- The log does not record which commit the binary was built from.
- Left, right, X, Y, SELECT and the shoulder buttons were not checked.
- `launch.sh` always returns 0 to the stock menu, so how the menu treats another exit code was not tested.

## Render harness run, 2026-11-28 about 19:56, host built from the render-harness sources

**Scenario:** seed 42, script `focus_down,focus_up,confirm,confirm,open_menu,cancel,focus_down,confirm,open_menu,focus_down,confirm`, read from a harness file in the app folder.
**Input method:** buttons were injected by software, as on the earlier run. No button was pressed by hand.

| Check | Result |
|---|---|
| Frames compared with the PC golden frames | 11 of 11 pixel-identical (`step-00` to `step-10`) |
| Frames | 11 |
| Average frame time | 23339 us (draw plus present) |
| Longest frame | 27534 us |
| Longest draw | 4819 us |
| Exit | 0 |

The device log is committed as `render-run.log`. The log does not record the commit the binary was built from. Frame times are from one run and are not a general figure.
