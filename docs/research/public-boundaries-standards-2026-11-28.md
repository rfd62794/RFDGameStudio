# Public safety boundaries and documentation standards (2026-11-28)

**Superseded in part:** a snapshot from before the owner's decisions of 2026-11-28; some current-state notes and recommendations below have since changed or are being acted on.

Not legal advice. "Common, not proven safe" means other public projects do it; that settles nothing legally.
Repository pages and raw files were read as excerpts.

## 1. Scope and the job

RFDGameStudio (MIT) is receiving files from a private source; [Trailswarm](https://github.com/rfd62794/Trailswarm)
(MIT) is a Game Boy game-playing agent. Job: match public practice on provenance, ROM boundaries and protocol docs with
little upkeep.

## 2. What we do today

Studio (`main` at `dab003f6`):
- Root `LICENSE` (MIT). No root `CONTRIBUTING.md`, `SECURITY.md`, `LICENSES/`, `REUSE.toml` or third-party list.
- 55 source files carry an SPDX header naming Apache (51 under `examples/`, 4 under `ts/src/games/`); one says
  `Apache-2.5`, which is not an SPDX identifier. No Apache licence text was found by file name. Header origin not checked.
- `examples/kingmaker-squads/CREDITS.md` credits a CC-BY 3.0 asset with author, licence and link.
- `README.md` marks parts of itself stale; its Quick Start installs a `requirements.txt` that is not at the root.
- Unmerged branch `docs/kit-provenance`: `docs/ENGINE_KIT_PROVENANCE.md` records paths, source revision, third-party
  finding, changes and a dated move log.

Trailswarm (`main` at `6acbea79`):
- `README.md`, `docs/LEGAL.md`: bring your own ROM with SHA-1, non-affiliation, MIT scope, history disclosure,
  takedown contact, PyBoy licence.
- `.gitignore` excludes `roms/` and generated tables, but no ROM, save or symbol file extensions. A file-name search of
  `main` history found no `.gb/.gbc/.gba/.sav/.ram/.rtc/.sym` file (names only, contents not scanned).
- Six `tests/fixtures/rom_states/*.state` files with no note on origin. `tests/fixtures/review/README.txt` says its
  `runs/` data is not committed; it now is.
- `docs/media/world.gif`; `src/pokeagent/data/ram_*.json` with names from an unlicensed symbol file; short text values
  in some fixtures; a local home-directory path in two files under `docs/directives/`.

No test-harness wire protocol document was found on either `main` (bounded text search).

## 3. Industry standard (licensing and provenance)

- **REUSE 3.3** [1]: per-file copyright and SPDX identifier; licence texts in `LICENSES/`.
- **Apache** [2-4]: ship the licence, keep existing notices; `NOTICE` only for what is legally required.
- **Chromium third-party record** [5]: source URL, version, revision, licence, local modifications.
- **DCO 1.1** [6]: contributors certify their right to submit the work.
- **GitHub** [7-9, 11]: no licence means default copyright; `CONTRIBUTING.md` and `SECURITY.md` are community files;
  takedown notices can disable content or a repository.

## 4. Common use cases (ROM-adjacent projects)

| Project (last push) | What the pages read show |
|---|---|
| pret/pokered (2026-11-24) [12] | Disassembly with ROM SHA-1s; no licence file detected |
| PokemonRedExperiments (2026-09-11) [13] | Own legally obtained ROM with SHA-1; MIT; commits `.state` files and a game-map GIF |
| stable-retro (2026-11-28) [14] | Commercial ROMs not included; per game commits `data.json` memory map, `.state`, `rom.sha`; bundles one non-commercial test ROM |
| PyBoy (2026-10-30) [15] | README shows game images; no ROM notice seen there. Save state writes video memory, screen buffer, internal RAM; not cartridge ROM directly |
| sm64 (2024-02-04), Shipwright, OpenRCT2 (2026-11-28) [16-18] | User supplies the original game for assets; Shipwright publishes supported hashes |

Nintendo's content guidelines [19] cover video and image sharing by **individuals only** and ask for creative input or
commentary; repositories are not mentioned. No public policy on committed game **text** was found.

## 5. Similar use cases (small protocol docs)

- **MCP** [20]: dated version, bumped only on incompatible change; unsupported-version error lists supported ones.
- **MCP conformance** [21]: named scenarios; an expected-failures file that fails when stale.
- **Jupyter 5.5** [22]: own version number; section per message; changelog; accept unknown fields.
- **TAP 14** [23]: version on line one; unknown lines do not fail a run by default.
- **DAP** [24]: JSON schema beside prose; capability exchange. **RFC 2119** [25]: defines MUST/SHOULD/MAY.

## 6. Comparison

| Row | Capability | Ours | Standard | Common | Similar | Mark |
|---|---|---|---|---|---|---|
| A | Licence clarity per file | Apache headers under MIT root | Text shipped, headers kept [1][3][4] | Core licences listed [14] | - | Gap |
| B | Moved-file provenance | Draft record, no holder/licence fields | [1][5][6] | `rom.sha` beside data [14] | - | Partial |
| C | Community docs | Stale README; no root security/contributing | [8][9] | Setup in README [13] | - | Gap |
| D | ROM exclusion | Policy and folder ignore | - | Bring your own [13][14][16-18] | - | Match; guard thin |
| E | Save states | Committed; policy omits their contents | - | Committed [13][14]: common, not proven safe | - | Gap in wording |
| F | Memory maps | Attributed; source unlicensed | No licence grants no reuse [7] | Maps committed [14]: common, not proven safe | - | Open |
| G | Game images, text, notices | One GIF; strong legal page | Individuals' sharing rules [19] | Images shown [13][15]: common, not proven safe | - | Notices ahead; images open |
| H | Protocol docs | None found | [25] | - | [20-24] | Gap |

## 7. Ranked recommendations

**Safe** = an agent can add it through normal review. **Owner** = needs the owner's decision first.

| # | Change | Repo | Effort | Decision | Rows |
|---|---|---|---|---|---|
| 1 | Ignore ROM, save and symbol extensions (`*.gb *.gbc *.gba *.sav *.ram *.rtc *.sym`) and add a test that fails if one is tracked. | Trailswarm | S | Safe | D |
| 2 | Confirm the Apache headers' origin; add `LICENSES/Apache-2.0.txt` and a README line stating which files it covers. Change headers (including `2.5`) only if the owner holds the rights and says so. | Studio | S | Owner confirms | A |
| 3 | Add a `rom_states/README` (ROM SHA-1, emulator version, how made, why kept) and fix the stale fixtures README. | Trailswarm | S | Safe | B, E |
| 4 | Correct `LEGAL.md`: save states hold video memory, a screen image and game RAM, so the GIF is not the only published game-derived visual data; mention fixture text. | Trailswarm | S | Owner (policy text) | E, G |
| 5 | Finish provenance: add copyright holder, licence here, third-party input and local changes; SPDX headers on moved own files matching `LICENSE` (no email needed here, though REUSE suggests a contact). Cite a private source only as "private repository" plus commit id and date; the private commit ids are kept (owner decision 2026-11-28). Partial adoption is not REUSE compliance. | Studio | S | Owner confirms holder and lineage | B |
| 6 | Add `SECURITY.md`, `CONTRIBUTING.md` (sign-off; no ROMs or unlicensed assets), a third-party list linking existing credits, and a working Quick Start. Later, one page per harness protocol: version in the first message, message table, unknown-field rule, MUST/SHOULD, changelog, conformance fixtures with an expected-failures list. | Studio / harness owner | M | Safe | C, H |
| 7 | Decide each published item: keep or replace `world.gif`; ask pret for permission, or generate `ram_*.json` locally from a user-fetched symbol file; synthesize fixture text; redact the home-directory path. | Trailswarm | S-M | Owner | F, G |

**Do not copy**
- Bundling any ROM, including a free test ROM as [14] does. ROMs are never published here.
- Treating another project's save states, memory maps or images as proof of safety.
- Rewriting history as routine cleanup: it changes hashes, does not reach forks, and GitHub Support will not remove
  non-sensitive data [10].
- An empty or catch-all `NOTICE` [2], or our headers on third-party files [3].

## 8. Sources

Undated pages: read 2026-11-28.

[1] [REUSE Specification 3.3](https://reuse.software/spec-3.3/), 2024-11-14 · [2] [ASF: Assembling LICENSE and NOTICE](https://infra.apache.org/licensing-howto.html) · [3] [ASF source header policy](https://www.apache.org/legal/src-headers.html) · [4] [Apache License 2.0, section 4](https://www.apache.org/licenses/LICENSE-2.0), 2004-01 · [5] [Chromium README.chromium template](https://chromium.googlesource.com/chromium/src/+/main/third_party/README.chromium.template) · [6] [Developer Certificate of Origin 1.1](https://developercertificate.org/) · [7] [GitHub: Licensing a repository](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository) · [8] [GitHub: Community health files](https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/creating-a-default-community-health-file) · [9] [GitHub: Adding a security policy](https://docs.github.com/en/code-security/getting-started/adding-a-security-policy-to-your-repository) · [10] [GitHub: Removing sensitive data](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository) · [11] [GitHub DMCA takedown policy](https://docs.github.com/en/site-policy/content-removal-policies/dmca-takedown-policy) · [12] [pret/pokered](https://github.com/pret/pokered) (its [licence API](https://api.github.com/repos/pret/pokered/license) returned 404) · [13] [PWhiddy/PokemonRedExperiments](https://github.com/PWhiddy/PokemonRedExperiments) · [14] [stable-retro](https://github.com/Farama-Foundation/stable-retro), [example integration](https://github.com/Farama-Foundation/stable-retro/tree/master/stable_retro/data/stable/Airstriker-Genesis-v0) · [15] [PyBoy](https://github.com/Baekalfen/PyBoy), [mb.py](https://raw.githubusercontent.com/Baekalfen/PyBoy/master/pyboy/core/mb.py), [lcd.py](https://raw.githubusercontent.com/Baekalfen/PyBoy/master/pyboy/core/lcd.py) (current master, not necessarily the pinned version) · [16] [n64decomp/sm64](https://github.com/n64decomp/sm64) · [17] [Ship of Harkinian](https://github.com/HarbourMasters/Shipwright) · [18] [OpenRCT2](https://github.com/OpenRCT2/OpenRCT2) · [19] [Nintendo Game Content Guidelines](https://www.nintendo.co.jp/networkservice_guideline/en/index.html), 2018-11-29, updated 2024-09-02 · [20] [MCP versioning](https://modelcontextprotocol.io/specification/versioning), current revision 2026-07-28 · [21] [MCP conformance](https://github.com/modelcontextprotocol/conformance), last push 2026-11-23 · [22] [Jupyter messaging](https://jupyter-client.readthedocs.io/en/stable/messaging.html), spec 5.5 · [23] [TAP 14](https://testanything.org/tap-version-14-specification.html), copyright 2015-2022 · [24] [Debug Adapter Protocol](https://microsoft.github.io/debug-adapter-protocol/specification) · [25] [RFC 2119 / BCP 14](https://www.rfc-editor.org/rfc/rfc2119), 1997-03
