# Engine kit: sources and move record

This file records where each file in `ts/src/engine/kit/` came from and when the move away from its earlier home
was completed. Add a row when a file is planned, and fill in its dates as each stage happens. A blank or
"pending" date means that stage has not happened. Paths, commit identifiers and document titles from private
repositories are not written here; they are recorded in the private project.

This is a record of the evidence available. It is not a legal opinion.

## Project lineage

The kit files come from the author's own private project. Separating shared code from it, file by file, is an
ongoing goal. A file moves here only when the private project's reuse record marks it as written in that project.

## Moved files

### `plots.ts` (hex plot geometry)

| Item | Record |
|---|---|
| Path here | `ts/src/engine/kit/plots.ts` and the original node test `ts/tests/_kit_source/plots.node.txt` (both on `main` via PR #300); the Vitest conversion `ts/tests/test_kit_plots.ts` is on PR #294 and not yet on `main` |
| Earlier home | the author's private project (location recorded there) |
| First written | 2026-11-21, by the repository owner |
| Copied | 2026-11-27 |
| Licence | MIT License (root [`LICENSE`](../LICENSE)) |
| Copyright holder | Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services) (as in the root [`LICENSE`](../LICENSE)) |
| Version | `a6273d0b` (PR #300 merge commit, source and original test); the Vitest conversion waits for PR #294 |
| Named consumer | pending |
| Old copy (private project) | pending: to be replaced by a locked copy generated from this repository |
| Reuse record | written in the private project; reusable now |
| Third-party input | none found for this group of files (an absence of a finding, not proof) |
| Names of other projects in the file | none recorded |
| Changes on the way in | code unchanged; comments pointing to private material removed; test converted to Vitest with the same 8 tests and 43 assertions |

The method is the common odd-r offset / axial hex grid technique. No external source is recorded for this
implementation.

Move log:

| Stage | Date | Evidence |
|---|---|---|
| Source and original test added here | 2026-11-28 | commit `4b99f2c0` |
| Test converted and private-terms guard added | 2026-11-28 | commit `32e2aaa7`, on PR #294 (not yet merged) |
| Source and original test merged to `main` | 2026-11-29 | PR #300, merge commit `a6273d0b` |
| Vitest conversion and guard merged to `main` | pending | PR #294 |
| Private copy replaced by a locked copy generated from this repository | pending | |
| **Move away completed** (this repository is the only owner) | pending | |

Crossing checklist (ADR-025). An item is shown only by raw output. This record holds none yet, so every item is
pending.

| Item | Status | What is recorded so far |
|---|---|---|
| 1. Boundary clean | pending | no other project's names recorded in the file; nothing recorded for other references |
| 2. Provenance recorded | pending | dates, licence, holder and the step 1 merge commit above; the Vitest conversion version waits for PR #294 |
| 3. Nothing borrowed | pending | a private-terms guard was added (`32e2aaa7`); no result for it or for a secret scan is recorded |
| 4. Tests travel and pass from a clean checkout | pending | test converted to Vitest; no run output is recorded |
| 5. Named consumer | pending | none recorded |
| 6. Fresh history | pending | commits listed in the move log; no raw output is recorded |
| 7. Old copy replaced (see [ADR-027](adr/ADR-027-private-consumers-locked-generated-copy.md)) | pending | none recorded |

## To clean up later

- Remove the temporary source copy `ts/tests/_kit_source/plots.node.txt`.
- Strengthen the private-terms guard.
