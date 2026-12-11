# Studio language: what others do

2026-11-30. Web findings were gathered by a research agent through a page summariser; claims about this
repository and the `mlua` library were checked directly.

## 1. Scope and the job

The Studio language of ADR-029 and ADR-030: rules, data files and later scripts. One owner and AI agents write them;
a low-end handheld, PC and web run them. Better means small, safe, portable and cheap to maintain.

## 2. What we do today

- Lua rules with YAML data (`games/`, `engine/`); `engine/systems/tutorial.lua` matches `when` rules.
- Handheld and PC: Lua 5.4 through `mlua` 0.12.3, created with plain `Lua::new()` (`hosts/core/src/contract.rs`,
  branch `directive/scrapyard-pocket-play`). That loads `io`, `os` and `package`.
- Web: Lua 5.3 through `fengari-web`, all standard libraries (`ts/src/engine/executor.ts`). `wasmoon` is a
  development dependency with no import found.
- No step or memory limit found in either.
- Chimera Scrapyard has its own seeded generator (`engine/systems/combat.lua`), and a test holds web and
  pinned results together (`ts/tests/test_chimera_scrapyard_determinism.ts`).
- Older primitives use `math.random`; Shoal and SlimeWorld use `os.time`, `os.date` or `os.clock`.

## 3. Industry standard

- **GameMaker:** objects run events in a fixed order (create, step, alarm, collision, draw) with parent
  inheritance; a no-code visual form exists [1].
- **Defold:** Lua with lifecycle callbacks and typed properties declared up front; asks for the common
  language subset because its runtimes differ [2].
- **Unreal:** programmers define row shapes, designers fill data tables; tags are registered in a dictionary [3].
- **PICO-8:** hard budgets for code size and instructions, seeded randomness, no standard Lua library [4].

## 4. Common use cases

- **Dialogue selection (Valve response rules):** facts matched against rules; the most specific wins and
  general ones are fallbacks [5].
- **Storylets (Yarn Spinner and others):** content with conditions and effects, an always-available
  fallback, a swappable selection rule [6].
- **Modding (Factorio):** data loads in ordered rounds; renames are migrations recorded in the save; its
  Lua is made deterministic and has no `io` or `os` [7].
- **Patching (RimWorld):** targeted patches replaced whole overwrites; failed sequences can hide errors [8].

## 5. Similar use cases

- **Home Assistant:** YAML automations grew branches, loops, variables and templates [9].
- **CEL and Starlark:** deliberately limited, terminating, deterministic languages [10] [11].
- **Google SRE Workbook:** features bolted onto a data format make a worse language than a designed one [12].

## 6. Comparison

| Capability | Ours | Standard | Common | Similar | Verdict |
|---|---|---|---|---|---|
| Data, rules, scripts | Three levels (ADR-030) | Split [1][3] | Split [7] | Split [12] | Matches |
| Choosing a rule | Dialogue ranks by specificity; not general | - | Specificity, fallback [5][6] | - | Gap |
| Layer overrides | Decided, not built | - | Ordered rounds [7][8] | - | Gap: order and errors |
| Word list and renames | Stable ids, save crosswalk; no list | Registry [3] | Recorded renames [7] | Old keys accepted [9] | Gap |
| Script limits | All libraries, no budget | Budgets [4] | Libraries removed [7] | Terminating [10] | Gap |
| Same result every run | Own generator in Scrapyard only | Seeded [4] | Deterministic [7] | Deterministic [11] | Partly |
| Same script everywhere | 5.4 and 5.3 | Common subset [2] | One modified Lua [7] | - | Gap |
| Rules stay simple | No loops decided | - | - | Warnings [9][12] | Matches |

## 7. Recommendations, ranked

1. **Close the script libraries and add budgets.** Handheld and PC: build Lua with a chosen library list
   (no `io`, `os`, `package`), remove `dofile` and `loadfile`, load text only, then add a memory cap and an
   instruction hook. A search of engine and Scrapyard Lua found none of these in use. Web: the same list,
   with a small stand-in for the clock calls older games use. *Script limits [4][7]; a hook alone does not
   stop long library calls [13].*
2. **One random source and ordered iteration in rule code**, grown from Scrapyard's generator; older games
   move when converted. *Same result [4][7][11].*
3. **Specify rule choice and layering:** most specific wins, a stated tie-break, a required fallback, a
   fixed merge order, and no silent failure. *Choosing, layers [5][6][7][8].*
4. **A versioned word list with recorded renames**, old spellings accepted. Do not use `on`, `off`, `yes` or
   `no` as words: PyYAML reads them as true or false (checked: `{on: 1}` loads as `{True: 1}`). *Words [3][7][9].*
5. **Level 1 shape:** a small fixed event set with a defined order, typed properties declared up front, a
   library equal to the level 0 words. *Split [1][2].*
6. **Before level 1, a short trial:** `wasmoon` (Lua 5.4) against `fengari` for matching results, size and
   limits, and speed on the handheld. Keep `fengari` until then; it has 32-bit integers and a different
   random generator [14]. *Everywhere [2][14].*

**Do not copy:** loops and templates creeping into YAML [9][12]; path patching whose failures can hide [8];
writing our own virtual machine now [15]; trusting a library's "safe" default as a sandbox [13].

**Not verified:** speed or hook cost on the handheld; the current GameMaker visual form; whether a script can
catch a budget error; which Lua version `wasmoon` 2.0 uses.

## 8. Sources (accessed 2026-11-30)

1. GameMaker manual, object events: <https://manual.gamemaker.io/monthly/en/The_Asset_Editors/Object_Properties/Object_Events.htm> (undated)
2. Defold manuals, Lua and script properties: <https://defold.com/manuals/lua/> (undated)
3. Unreal, data-driven gameplay and gameplay tags: <https://dev.epicgames.com/documentation/en-us/unreal-engine/using-gameplay-tags-in-unreal-engine> (undated)
4. PICO-8 manual v0.2.7: <https://www.lexaloffle.com/dl/docs/pico-8_manual.html> (2014-2025)
5. E. Short on dynamic dialogue: <https://emshort.blog/2012/03/16/gdc-2012-talk-on-dynamic-dialogue/> (2012)
6. E. Short on storylets: <https://emshort.blog/2019/11/29/storylets-you-want-them/> (2019); Yarn Spinner primer: <https://docs.yarnspinner.dev/write-yarn-scripts/advanced-scripting/storylets-and-saliency-a-primer> (undated)
7. Factorio data lifecycle, migrations, libraries: <https://lua-api.factorio.com/latest/auxiliary/data-lifecycle.html>, <https://lua-api.factorio.com/latest/auxiliary/libraries.html> (undated)
8. RimWorld patch operations: <https://rimworldwiki.com/wiki/Modding_Tutorials/PatchOperations> (2025)
9. Home Assistant building blocks and release 2024.10: <https://www.home-assistant.io/building-blocks/> (2024)
10. CEL specification: <https://raw.githubusercontent.com/google/cel-spec/master/doc/langdef.md> (undated)
11. Starlark specification: <https://raw.githubusercontent.com/bazelbuild/starlark/master/spec.md> (undated)
12. Google SRE Workbook, configuration: <https://sre.google/workbook/configuration-specifics/> (undated)
13. mlua documentation: <https://docs.rs/mlua/latest/mlua/struct.Lua.html>; LuaSandbox differences: <https://www.php.net/manual/en/reference.luasandbox.differences.php> (undated)
14. fengari README: <https://raw.githubusercontent.com/fengari-lua/fengari/master/README.md>; wasmoon: <https://github.com/ceifa/wasmoon> (undated)
15. Godot FAQ: <https://docs.godotengine.org/en/stable/about/faq.html> (undated)
