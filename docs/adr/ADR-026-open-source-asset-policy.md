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
2. **Allowed licences:** CC0 preferred; MIT-compatible licences with the notice kept; CC-BY only with the credit recorded.
3. **Never allowed:** share-alike (`*-SA-*`), GPL, AGPL, LGPL, non-commercial (`*-NC-*`), or an unknown licence.
4. **Record every reused file** in `docs/assets/third-party.yaml`: path, source_url, licence (SPDX id), version, changes, credit, date_added. Check the licence on the project's own page, not a mirror.
5. **No game specifics.** Nothing may copy Mojang or other games' models, textures, proportions or names. A blocky style is fine.
6. **No unmodified resale** of packs that forbid it (for example KayKit Adventurers).
7. **Enforced by test:** `tests/test_third_party_assets.py` fails on a recorded asset with no source_url or licence, or a disallowed licence. The manifest starts empty.

## Consequences

- Good: each reused file has a traceable source and licence; the rule is checked, not remembered.
- Good: gaps fill slowly from open sources toward reusable components.
- Bad: each adoption costs a manifest entry and a licence check on the project page.
- The test cannot judge whether a stated SPDX id is true; the licence check on the source page stays a human step.
