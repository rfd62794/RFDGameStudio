---
status: accepted
date: 2026-11-29
decision-makers: Robert Floyd Dugger
consulted: Claude (audit of open-source candidates)
informed: Agents working in RFDGameStudio and ElderIchor
---

# ADR-026: Open-source asset and code reuse policy

*Format: MADR 4.0.0, as ADR-025. Under ADR-017 this text is immutable once landed; a change is a new ADR.*

**Related:** ADR-014 (shared engine modules by default), ADR-025 (shared core, many hosts), the "reuse before build" rule.

## Context and Problem Statement

The studio has gaps in its data files (models, textures, sounds, code) and a direction toward Reusable Components and Systems. Good open-source material exists (CC0 candidates the audit noted: Kenney Cube Pets and Blocky Characters, two Quaternius animal packs, KayKit Adventurers). Without a rule, third-party files arrive without a recorded licence, or with one this MIT project cannot carry.

## Decision

Robert, 2026-11-29: "I approve all rules for open source filling the gaps, permanent rule for the project. We slowly fill in what we can in the Data Files, working toward Reusable Components and Systems within RFD Game Studio."

1. **Reuse before build.** Look for an open-source solution first.
2. **Allowed licences (allowlist of exact, case-sensitive SPDX ids):** `CC0-1.0` (preferred), `MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`, `ISC`, `Unlicense`, `0BSD`, `Zlib` with the notice kept; `CC-BY-4.0` and `CC-BY-3.0` only with the credit recorded. Anything else fails, including non-SPDX spellings (`CC BY 4.0`, `CC0 1.0`), `Proprietary`, OR-expressions (`MIT OR GPL-2.0`) and an empty value. `CC-BY-ND-*` is not allowed: no-derivatives blocks adapting an asset, and reuse here means adapting.
3. **Never allowed:** share-alike (`*-SA-*`), GPL, AGPL, LGPL, non-commercial (`*-NC-*`), or an unknown licence.
4. **Record every reused file** in `docs/assets/third-party.yaml`: path, source_url, licence (SPDX id), version, changes (`none` allowed), credit, date_added (YYYY-MM-DD); source_url must be https and duplicate keys in an entry are rejected. Check the licence on the project's own page, not a mirror.
5. **No game specifics.** Nothing may copy Mojang or other games' models, textures, proportions or names. A blocky style is fine.
6. **No unmodified resale** of packs that forbid it (for example KayKit Adventurers).
7. **Enforced by test:** `tests/test_third_party_assets.py` fails on a recorded asset missing any required field, with a licence outside the allowlist, or CC-BY without credit. The manifest starts empty.

## Consequences

- Good: each reused file has a traceable source and licence; the rule is checked, not remembered.
- Good: gaps fill slowly from open sources toward reusable components.
- Bad: each adoption costs a manifest entry and a licence check on the project page.
- The test cannot judge whether a stated SPDX id is true; the licence check on the source page stays a human step.
- Register mapping: `content/provenance-register.yaml` describes `third-party-licensed` as CC0/CC BY. MIT, Apache, BSD and other allowlisted entries use the same `third-party-licensed` source with the licence stated in the evidence. If a register validator rejects that, the register vocabulary needs a follow-up; this ADR does not edit the register.
