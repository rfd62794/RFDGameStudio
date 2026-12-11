---
status: accepted
date: 2026-11-28
decision-makers: Robert Floyd Dugger
consulted: Claude
informed: Agents working in RFDGameStudio
---

# ADR-028: An automated capture is device proof; the Miyoo Mini Plus is supported

*Format: MADR 4.0.0.*

**Amends:** ADR-025, in its proof rule (the "photo or recording" of the Host proof level and the "photo" of clause 11). ADR-025's text is unchanged.
**Related:** ADR-016, ADR-017, ADR-025.
**Number:** ADR-026 is reserved by ADR-025 for native clients, and ADR-027 is in use on another branch.

## Context and Problem Statement

ADR-025 asks for a photo or recording on the reference device before a host counts as proven there, and its lapse guard (clause 11) holds back any second native target until the first native host has run one existing Lua game on the Miyoo, with a photo. A hand photo needs a person holding the device.

On November 28, 2026 `games/chimera_wilds` ran on Robert's Miyoo Mini Plus through `hosts/miyoo/`. Screens were captured from the device's framebuffer by software and the host wrote its run log. Robert decided the same day:

> "Photos need to be automated by you, I'm hands-off from now on"

> "We can confirm Miyoo Mini Plus Compatible now."

## Decision Drivers

- Device proof should not need Robert to hold, press or photograph a device.
- Robert's proof standard: a claim counts only with raw evidence.
- A proof should be repeatable and comparable from one run to the next.

## Considered Options

1. **A framebuffer capture taken by software, with the run log.**
2. **A hand photo**, as ADR-025 wrote it.
3. **An external camera** pointed at the device.

## Decision Outcome

Chosen option: **a framebuffer capture with the run log**, because it needs no person and no extra hardware, and it can be repeated and compared pixel by pixel.

### The decision

1. **Device proof may be an automated capture taken from the device's framebuffer, plus the run log of that run, in place of the hand photo.** This applies wherever ADR-025 asks for a photo. A photo or recording remains acceptable. The capture must come from the reference device itself: a PC rendering, an emulator or a stand-in does not count. The record names the model and firmware, and says how input was produced.

2. **The Miyoo Mini Plus (model MY354, stock firmware 202306282128) is Supported for Chimera Wilds.** The evidence is in `docs/state/miyoo-host/`. The status covers that model, firmware and game. Other Miyoo models, other firmware, Onion and other games are not covered by this record.

3. **ADR-025 clause 11's lapse guard is satisfied.** The first native host has run one existing Lua game on the Miyoo, with proof and with no change to that game's files, so the guard no longer holds back a second native target. The rest of ADR-025 is unchanged, including that native work is justified only by a device in hand.

### Consequences

- Good, because device proof can be collected and repeated without Robert.
- Good, because ADR-025's cost "devices whose final proof needs a person holding them" no longer applies to the Miyoo.
- Bad, because a framebuffer capture shows what the software wrote, not what the panel shows. It does not prove panel orientation, colour or brightness, or find a damaged screen.
- Bad, because button presses injected by software do not prove the physical buttons.

Neither limit is claimed as proven by this record.

### Confirmation

- A device listed as "supported" has its capture, run log, model, firmware and input method recorded under `docs/state/`.
- The proof is redone when the host changes (ADR-025, proof policy).

## Pros and Cons of the Options

### Framebuffer capture with the run log

- Good, because it is automatic and exact.
- Bad, because it cannot see the physical screen or buttons.

### Hand photo

- Good, because it shows the panel as a player sees it.
- Bad, because it needs a person every time.

### External camera

- Good, because it sees the panel without a person holding anything.
- Bad, because it needs hardware and setup the studio does not have, and its images cannot be compared exactly.
