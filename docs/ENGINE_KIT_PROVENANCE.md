# Engine kit: sources and move record

This file records where each file in `ts/src/engine/kit/` came from, what it references, and when the
move away from its earlier home was completed. Add a row when a file is planned, and fill in its dates as
each stage happens. A blank or "pending" date means that stage has not happened.

This is a record of the evidence available. It is not a legal opinion.

## Project lineage

The kit files come from **ElderIchor**, the author's own private project (earlier working name
BitCraftLab). That project started from the open-sourced BitCraft server code and ran on SpacetimeDB.
Separating from both, file by file, is an ongoing goal. A file moves here only when the private project's
reuse ledger marks it as written in that project.

## Moved files

### `plots.ts` (hex plot geometry)

| Item | Record |
|---|---|
| Path here | `ts/src/engine/kit/plots.ts`, test `ts/tests/test_kit_plots.ts` |
| Earlier path | `agents/lib/plots.ts`, test `agents/test/plots.test.ts` (private repository) |
| First written | 2026-11-21, private commit `2e278b4e`, by the repository owner |
| Copied from | private trunk at `fb4cb022` (2026-11-27) |
| Licence | MIT License (root [`LICENSE`](../LICENSE)) |
| Copyright holder | Copyright (c) 2026 RFD IT Services Ltd. |
| Version | merge commit, pending |
| Named consumer | pending |
| Old copy (private repository) | pending: to be replaced by a locked copy generated from this repository |
| Ledger verdict | written in the private project; reusable now; one commit in its history there |
| Third-party input | none found for this group of files (the salvage report calls this an absence of a finding, not proof) |
| Recorded mentions of BitCraft / SpacetimeDB in the file | 0 / 0 |
| Changes on the way in | code unchanged; comments referring to private design documents and unmerged branches removed; test converted from `node:test` to Vitest with the same 8 tests and 43 assertions |

References named by the original comments:

- Two private design specifications (the plot specification and the nodes-and-shards specification), which
  set the naming and coordinate conventions.
- A planned shared hex helper that did not exist at the time, so the file carries its own copy of five
  axial-coordinate helpers.
- The method itself is the common odd-r offset / axial hex grid technique. No external source is recorded
  for this implementation.

Move log:

| Stage | Date | Evidence |
|---|---|---|
| Source and original test added here | 2026-11-28 | commit `4b99f2c0` |
| Test converted and private-terms guard added | 2026-11-28 | commit `32e2aaa7` |
| Merged to `main` | pending | |
| Private copy replaced by a locked copy generated from this repository | pending | |
| **Move away completed** (this repository is the only owner) | pending | |

Crossing checklist (ADR-025). An item is shown only by raw output. This record holds none yet, so every item is
pending.

| Item | Status | What is recorded so far |
|---|---|---|
| 1. Boundary clean | pending | 0 / 0 mentions of BitCraft / SpacetimeDB; nothing recorded for the other named references |
| 2. Provenance recorded | pending | paths, private commits, licence and holder above; the version waits for the merge commit |
| 3. Nothing borrowed | pending | a private-terms guard was added (`32e2aaa7`); no result for it or for a secret scan is recorded |
| 4. Tests travel and pass from a clean checkout | pending | test converted to Vitest; no run output is recorded |
| 5. Named consumer | pending | none recorded |
| 6. Fresh history | pending | commits listed in the move log; no raw output is recorded |
| 7. Old copy replaced (see [ADR-027](adr/ADR-027-private-consumers-locked-generated-copy.md)) | pending | none recorded |

## To clean up later

- Remove the temporary source copy `ts/tests/_kit_source/plots.node.txt`.
- `ts/tests/test_kit_private_terms.ts` stores the guarded names with a reversible encoding, so it hides
  nothing. Rename or replace the guard. Accepted for now by the owner on 2026-11-28.
- The lineage names above can be revisited once the separation is complete.
