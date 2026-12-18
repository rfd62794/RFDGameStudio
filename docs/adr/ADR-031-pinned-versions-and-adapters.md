---
status: accepted
date: 2026-11-30
decision-makers: Robert Floyd Dugger
consulted: Claude
informed: Agents working in RFDGameStudio and ElderIchor
---

# ADR-031: Pinned versions, and adapters where a version differs

*Format: MADR 4.0.0 (Markdown Architectural Decision Records).*

**Owner decision:** 2026-11-30, in his words: "We need to pin to a Lua Version, and we need to work toward
the Studio using Pinned Versions across everything, or work on adapters if things are built on alternate
versions, to allow cross-walking where we can."

**Related:** ADR-025, ADR-029, ADR-030.

## Context and Problem Statement

Measured on 2026-11-30, the same game rules meet three Lua versions:

| Where | Lua today | How it is chosen |
|---|---|---|
| Handheld and PC host | 5.4.9 | `mlua` 0.12.3 with `lua54`; `lua-src` 551.1.1 in the lock file |
| Studio Python runtime (`studio/executor.py`) | 5.5 | the default `LuaRuntime` of `lupa` 2.8 |
| Some tests | 5.3 and 5.4, plus the default | `lupa.lua53`, `lupa.lua54`, `lupa.LuaRuntime` |
| Web | 5.3 | `fengari-web` 0.1.4 |
| `wasmoon` 1.16.0 (development dependency) | 5.4 | bundled |

Other pins are partial: Python is held to 3.12 by `pyproject.toml`; the handheld build image is pinned by
digest; there is no pin file for Node or Rust; most entries in `ts/package.json` are ranges held only by
the lock file.

## Decision Drivers

- A rule must give the same result on every device.
- A build made today must be buildable again later.
- Older games must keep working while they move.

## Decision Outcome

### 1. Lua is pinned to 5.4

The reference is **Lua 5.4.9**, which the handheld already runs.

- Native hosts keep `lua54`.
- Python code and tests ask for `lupa.lua54` by name. The default runtime is not used.
- A test reports the Lua version of each runner and fails when one that claims the pin differs.

### 2. Everything is pinned

Languages, runtimes, toolchains, build images and libraries have an exact version in a file in the
repository, with lock files committed. A test fails when an installed or declared version drifts. A
version changes on purpose, in its own change, with the full suite.

### 3. An alternate version needs a declared adapter

| Part | Rule |
|---|---|
| Declared | Name, version, why it differs, and what would retire it |
| Adapter | One place translates between it and the pin; games do not work around it |
| Cross-walk | The same cases run on both, and differences are listed |
| Data and saves | Move between versions only by recorded, step-by-step migrations |

**First declared alternate:** web play on `fengari` (Lua 5.3). Rules stay in the subset 5.3 and 5.4 share
(ADR-025) and run the same cases on both. It is retired if a trial shows a Lua 5.4 web runtime (for
example `wasmoon`) matches results, can be limited safely, and performs well enough.

### 4. ElderIchor

ElderIchor adopts the same pin for anything it shares with the studio, and declares its own alternates.

## Consequences

- Good, because test results speak for the device.
- Good, because upgrades become visible, chosen changes.
- Bad, because moving the Python runtime off the default may expose failures in older games.
- Bad, because pins must be refreshed deliberately or they go stale.

## Not decided here

The exact Python, Node and Rust patch versions, which the first pinning change records.

## Confirmation

The version test passes on each machine that builds or tests; the Python runtime reports Lua 5.4; the web
adapter's shared cases pass on both runtimes.
