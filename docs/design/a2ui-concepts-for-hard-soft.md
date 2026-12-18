# What A2UI's concepts offer the Hard/Soft vocabulary

Status: **notes, not a decision** (Dec 10, 2026). Input to the first runner's directive (ADR-029, ADR-030).
Owner, Dec 10, 2026: "even if it proves not always directly reusable, I think there's a lot we can learn and
reuse from the Concepts, especially within the move to a Hard/Soft Vocabulary."

Each idea below applies to rules and data whether or not a game ever draws an A2UI screen.
Compare with the A2UI plan (PR #405) and the pilot catalog on `claude/a2ui-pilot`.

| A2UI concept | Studio use | Take it? |
|---|---|---|
| **Catalog:** one JSON Schema file lists every component, property and enum | One machine-readable list of hard words per namespace and version. Loaders, editors and agents read the same file | Yes |
| **Catalog id and version** | Same job as `schema: <name>@<major.minor>` (ADR-029). Keep our form | Already have |
| **Structure apart from data:** components bind to a data model by path | Rules and screens hold hard words; text and numbers live in data and change without touching either | Yes |
| **Named actions with context:** a button emits `event.name` plus values | One event list for UI and rules: a screen's action is the signal a rule's `when` matches | Yes, first |
| **Declared targets:** `x-rfd.targets` (web, canvas, native) in the pilot catalog | Each hard word says which runners support it, so a gap is a load error and not a surprise in play | Yes |
| **Declared fallback** for a component a renderer lacks | For drawing only. A rule runner never guesses at a word it does not know (ADR-029 refuses it) | Presentation only |
| **Catalog as the contract for a model** | An agent drafting dialogue, tutorials or secrets gets the word list and is checked at load like any author | Yes |
| **Client functions** (`@call`, `formatString`) | Only as a closed list of named functions. ADR-029 allows no free expressions | With limits |

## Gap to close

The pilot catalog marks targets but does not mark which properties are hard and which are soft. ADR-029 asks
every file under it to declare that. An annotation beside `x-rfd` (for example `x-rfd.soft: ["text"]`, with the
rest hard) would let one file serve both checks.

## Suggested first use

Name the events once. When the Shoal settings pilot emits actions such as sound on/off or close, record those
names in the same list the rule matcher reads (ADR-029 order 1, grown from `engine/systems/tutorial.lua`).
