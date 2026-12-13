# rpgCore concept library

Ideas salvaged from the retired project rpgCore so they survive without its code. Each card says what the idea is, why it is worth keeping, where it came from, whether it ever worked then, and where it could live now. "Built" means the old code or data read as complete; nothing was run. Cards are research notes, not approved features, and the studio comparison on each card is a shallow search.

144 cards: 64 partly built, 39 built, 32 document only, 9 failed.

Full cards: [documents](rpgcore-concepts-documents-2026-11-30.md), [code and tests](rpgcore-concepts-code-2026-11-30.md).

## Salvage first: from documents

Chosen for fit with the current game, low cost on a handheld, and being missing or only half present today.

1. **Stances you reveal** (with "five kinds of answer"): a tested shape for talks that matter, bounded in size.
2. **The room gets brighter**: one number per beat; the largest effect for the smallest cost found.
3. **Cues, marks and a stagehand**: turns the stage-play theme into data the game can run.
4. **The one that was yours**: uses the part history the game already keeps and gives it a face.
5. **Idle habits tell who they are**: makes the filling Yard feel alive with one habit per character.
6. **Every people names it differently** (with "field notes that doubt themselves"): a ready method for buried lore.
7. **Names for every kind of mix**: readable brand combinations, visible seams and a next thing to collect.
8. **Hands-on, review, or leave it**: lets a young player and an adult share one game.
9. **A slip from the repair bench** (with "reviews after the show"): every run, won or lost, leaves a specific keepsake.
10. **Auditions and form**: a theatre-shaped preview of a new part or ally.
11. **Better, worse, or different**: the cheapest readability win for the swap screen.
12. **Advantage with a reason**: if brand matchups are added, the reason line is what a child will remember.

## Salvage first: from code

Chosen for fit with an all-ages handheld, small cost, and value a player or maintainer would notice.

1. Treeline Watchers: a whole relationship told in three lines; suits characters met between fights.
2. Almost Said Yes: friendly chance that cannot stall.
3. Odds Before the Tap: the studio already does this in fights, so extending it is cheap.
4. Words Open Replies: makes buried lore useful.
5. Rival Blinks First: very cheap readability on a small screen.
6. Journey Diary: turns each run on the web map into a keepsake.
7. How We Met: gives the gallery a story with a few stored fields.
8. Living Title Yard: the front menu already has the bots; only habits are missing.
9. Gone Quiet: a reversible, gentle consequence for the world map.
10. Body Picks the Gait: parts that change how a bot moves, built so the roundness fault cannot recur.
11. Look Without Touching: protects hints, odds and bots as the rules grow.
12. Odds Proven by Trials: catches balance faults that formula tests miss.

Close behind: Resting Champions, Loser Learns Too, Brightening Home, Place Sense Sheet, Two Ways Home (only with a reachability test).

## Lessons: from documents

1. **A test never writes into the real project.** 214 of the 220 archivist session logs under `docs/session_logs/` hold the unit test's fake report.
2. **Check every path a generated brief names.** A brief reported high confidence while naming a save-format document and a repair tool that were never tracked (`923a3886:docs/session_logs/20260225_214121_herald.md`).
3. **Numbers are computed, never copied.** Test and file counts differ across documents; the final analysis found 13 of 22 root audits stale, 6 unverifiable, and 65 failures plus 54 errors (`02aef64a:PHASE_0_REPO_ANALYSIS_2026-06-18.md`).
4. **"Ready" means run on the target.** A handheld optimisation report declared release readiness from estimated memory figures, and the earlier history study saw no device proof; a "100% success" show was a three-second scripted walk.
5. **One home for each canon table.** One constitution lists five cultures and then six; life stages run over levels 0 to 10 in one page and 0 to 5 in another; the node count of the world map does not match its own parts.
6. **No blind find-and-replace over story text.** A late rename left a trading people living in the wrong region in several lore pages; salvage lore from earlier copies such as `ac0902c3:docs/WORLD.md`.
7. **Move documents, do not copy them.** The same pages exist under root, `docs/`, two or three reorganised folders and archive copies.
8. **A spec written and approved by the same chain is not reviewed.** Validation reports scored their own specs and approved them the same day.
9. **Write only the rules a check can enforce.** Rule files demanded full type coverage and 95% test coverage, yet the final analysis found whole packages barely tested.
10. **One vision per game, replaced openly.** The north star moved from a clan war to six linked games to four worlds round one home within about a week.
11. **Design one slice ahead.** Personality, lifecycle, world map and dialogue modes got detailed contracts and budgets in the last days and were mostly never built.
12. **A missing file must fail loudly.** Agent prompts were moved and the loaders silently read empty text (found by the systems study).

## Lessons: from code

1. **Tests built what the game never builds.** The roller test attaches a body value real creatures lack. The leaving-ending test sets the parts counter to a value play cannot reach. The systems report found the same pattern for expeditions and breeding. Build test subjects through the real entry point.
2. **Tests passed while testing nothing.** A static count at the final commit finds 22 of 1,251 test functions under `tests/` with no assertion or expected-error check (a few are helpers named like tests). The only test of permanent loss prints a count and asserts nothing. One "no actions left" test ends in an empty statement, and an "action costs one" test subtracts one itself.
3. **Screen-position tests outlive their buttons.** A test clicks where a "wait" button used to be. That spot now holds the gift button, which does nothing without resources, so the test still passes (static reading). Test by action id, not by pixel.
4. **Two owners of one number disagree.** Rest threshold 5 against recovery threshold 50; a settlement's owner held in two places; drawn water and slow water read from different tracks (world report). Give each rule one owner.
5. **A reward that nothing can raise is not a feature.** Home brightness, learned words, the standout report and the next-wave preview had no caller or no source of change. Add a check that every counter can move in play.
6. **Winning conditions need a reachability test.** One of the two ways to win could not happen on the shipped map.
7. **Text promised more than rules did.** "Return tomorrow" with no wait; "observe" with a cost and no result.
8. **Rewrites threw away finished ideas.** Lineage trimming, earned titles, run records and the variety check were deleted within days, and I found no rebuilt version. Move small rules with their tests before replacing a system.
9. **Silent fallbacks hid breakage.** Missing values were replaced by defaults (the roundness default is the clearest case), so nothing failed loudly. Treat an unknown or missing rule field as an error.

## Every card by area

### Audio-visual (8)

| Concept | Then | Tone | Possible home | Card |
|---|---|---|---|---|
| Brightening Home | partly built | fine | The Scrapyard home yard, designed to fill as friends are freed; light and colour could follow. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Faces from a few numbers | partly built | fine | Scrapyard portraits and the shadow-to-filled Gallery bodies; silhouettes designed, a mood table is studio-new. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Motion before art | built | fine | Scrapyard combat-feel releases already order timer, hits, effects, bodies. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Name Your Colours | built | fine | Scrapyard colour skins or a player's team in any studio game; not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| No-Spoiler Reel | built | fine | Any Scrapyard prize, chance event or part reveal; not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Suspense dice | built | fine | Scrapyard chance events and hit-odds reveals; studio-new. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| The device wears the damage | partly built | fine | the old controller that flickers in Scrapyard act 2; the flicker is designed, tying its text style to its... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| The room gets brighter | built | fine | Scrapyard stage lighting during talks, or stage palettes warming as a character wakes; studio-new (stages... | [documents](rpgcore-concepts-documents-2026-11-30.md) |

### Characters (10)

| Concept | Then | Tone | Possible home | Card |
|---|---|---|---|---|
| Almost Said Yes | built | reword | Scrapyard character recruitment or any shared "trust" rule; not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Auditions and form | partly built | fine | a Scrapyard intermission or Yard rehearsal bout to try a part or ally; studio-new. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Factions with seams | document only | reword | Scrapyard brands or zones with scripted, wavering and friendly members; the wake-from-script theme already... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Friends who cross over | partly built | reword | Scrapyard freed characters moving to the Yard; designed already through returns and choices. Keep the... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Idle habits tell who they are | partly built | fine | freed characters in the Scrapyard Yard each with one idle habit; the filling Yard is designed, idle habits... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Nature first, then life | partly built | fine | SlimeWorld creatures, or Scrapyard bots whose habits come from parts worn; studio-new. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| The Quiet Sweeper | partly built | fine | A Scrapyard character or rumour source; not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| The scholar who stopped writing | document only | fine | a late Scrapyard hidden place or cataloguer who has stopped cataloguing; studio-new. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Trust is earned differently | partly built | reword | Scrapyard characters' trust beat, conditions per character; Lost Things conditions already do part of this. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Who you bring changes the room | document only | fine | Scrapyard worn-part and brand-set situation lines already cover the part version; companion presence is... | [documents](rpgcore-concepts-documents-2026-11-30.md) |

### Combat (13)

| Concept | Then | Tone | Possible home | Card |
|---|---|---|---|---|
| A rival with a lookahead | built | fine | Scrapyard rival styles (how far ahead a bot plans, when it blocks); studio-new as data. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Advantage with a reason | partly built | fine | Scrapyard brand matchups if added; the studio has a shared wheel-relation module, reason lines are studio-new. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Fair start circle | built | fine | any studio action game; parked. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Helper of the Match | partly built | reword | Scrapyard after-fight screen naming the best part; not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Heritage leans, gear decides | partly built | fine | Scrapyard already has this (moves come from equipped parts). | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Last One Standing | built | reword | Scrapyard rival move choice, which currently weighs expected damage; situational quirks not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Same map, other verb | failed | fine | parked. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Shape says stat, hat says job | partly built | fine | Scrapyard silhouette language for head part as role hint; related to part sets, otherwise parked. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Sit-Down Meter | failed | fine | The racing game; not compared. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Size changes the road | partly built | fine | Scrapyard frame weight against stage floors (ice, grating, sand); studio-new. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Slip Past or Stand | partly built | reword | A Scrapyard hazard event ("pass, or take the longer way"); a movement puzzle was not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Soft Second Chance | partly built | fine | Any studio action game; not compared. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Weight you can feel | partly built | fine | parked; possible for a heavy part in Scrapyard. | [documents](rpgcore-concepts-documents-2026-11-30.md) |

### Creatures and breeding (11)

| Concept | Then | Tone | Possible home | Card |
|---|---|---|---|---|
| Body Picks the Gait | failed | fine | Leg parts in Scrapyard, or the racing game; legs have a speed number, no movement styles found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Capped fame | built | fine | breeding or part-drop weighting in any studio collector; studio-new, parked. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Defined by what is missing | partly built | fine | a Scrapyard near-complete body with one empty socket that characters remark on; studio-new. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Home Ground Helps | built | fine | Scrapyard fight stages (currently scenery) or the racing game; not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| How We Met | partly built | fine | Scrapyard gallery: where each part or bot was first got; the gallery lists who was met, no such card found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Learned moves get names | partly built | fine | Scrapyard parts remembering a signature move from a former wearer; studio-new (no on-device learning... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Looks are the inheritance | built | fine | the studio already has procedural creature drawing (shape and paper-doll modules); player-named varieties... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Names for every kind of mix | partly built | reword | Scrapyard part sets mixing brands (matched, friendly pair, clashing pair, patchwork) with visible seams;... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Names for the Mix | partly built | reword | Scrapyard brand mixes: titles for builds; brand sets give bonuses, mix titles not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Resting Champions | partly built | fine | Scrapyard retired bodies or frames in the gallery; not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Throwbacks with a paper trail | partly built | fine | SlimeWorld breeding; for Scrapyard, a part's list of past wearers is already the "memory" mark. | [documents](rpgcore-concepts-documents-2026-11-30.md) |

### Economy (5)

| Concept | Then | Tone | Possible home | Card |
|---|---|---|---|---|
| Heavy Drinks More | built | fine | Scrapyard heavy parts against move uses or power; not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Knowledge you can give away | document only | fine | Scrapyard patterns taught by returning body pieces; related design exists, a spendable teaching resource... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Mystery finds, named at rest | partly built | fine | a Scrapyard part with an unknown owner, revealed by a cataloguer; the memory mark is designed, a delayed... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Scrap could fix the ship | document only | fine | Scrapyard scrap currency (designed) spent on the Yard against a story goal; the dual use is studio-new. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Three flows, three feelings | partly built | reword | parked; Scrapyard chose a single currency, which suits all ages better. | [documents](rpgcore-concepts-documents-2026-11-30.md) |

### Engine (6)

| Concept | Then | Tone | Possible home | Card |
|---|---|---|---|---|
| Changes as named records | document only | fine | the studio already plans replay from seed and record; a change log is studio-new. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Computed stats only | partly built | fine | studio combat already computes from parts; keep the rule. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Family Tree Trim | built | fine | Shared save engine rules for any breeding or build history; not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| One door for new creatures | partly built | fine | part and character loading in the studio; it already validates data and migrates saves. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| One logical screen everywhere | partly built | fine | studio already has a shared core with many hosts. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Truth in one place, views plug in | partly built | fine | studio hosts already load and call one core. | [documents](rpgcore-concepts-documents-2026-11-30.md) |

### Events (10)

| Concept | Then | Tone | Possible home | Card |
|---|---|---|---|---|
| A slip from the repair bench | partly built | reword | Scrapyard "falling sends you to the yard, where someone has noticed"; designed, a mechanic's ticket naming... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Cues, marks and a stagehand | partly built | fine | Scrapyard act openings, boss "big number" entrances and intermissions as YAML cue sheets; the musical... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Farewells with weight | partly built | not for kids | the Scrapyard story design already has a gentler version (a story loss, a place that stays, an optional... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Gone Quiet | partly built | fine | Chimera Scrapyard hidden places or rotating cast; not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Morning Arrival | built | reword | The Scrapyard home yard, where freed characters gather; an arrival card was not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| One road for every outing | failed | reword | SlimeWorld already has dispatch; Scrapyard roads and events are the related design. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Pause at the Find | partly built | fine | Between-fight events with pre-written lines; events exist as a design. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Reviews after the show | built | fine | Scrapyard Gallery character pages as playbill notices, fitting the stage theme; studio-new. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| The one that was yours | document only | fine | a Scrapyard rival wearing a part you traded or gave back, greeting you with it; wear-their-part lines are... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| The world turns overnight | partly built | fine | a between-runs news line in the Scrapyard Yard; studio-new there. | [documents](rpgcore-concepts-documents-2026-11-30.md) |

### Interface (13)

| Concept | Then | Tone | Possible home | Card |
|---|---|---|---|---|
| A map that explains itself | partly built | fine | the Scrapyard web map (heard of, seen, cleared, secret); the web map is designed, this state-by-state look... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| An author's dashboard | failed | fine | a story-state viewer for Scrapyard beats and Lost Things; studio-new. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Better, worse, or different | document only | fine | Scrapyard part swap screen; studio-new. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Five kinds of answer | built | reword | Scrapyard replies, trimmed to two or three for the handheld; studio-new as a writing frame. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Hands-on, review, or leave it | document only | fine | Scrapyard options such as auto-pick moves or auto salvage; hold to repeat and a skippable tutorial are... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Living Title Yard | built | fine | Scrapyard front menu already places random bots in the yard; movement habits not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Odds Before the Tap | partly built | fine | Scrapyard already shows hit chance per target in fights; extend to events, trades and roads. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Packing by shape | document only | fine | parked; costly with handheld buttons. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Rival Blinks First | built | fine | Scrapyard fight telegraphing on the handheld; attack animation is planned, a pre-move marker not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Rooms with slots and rules | document only | fine | parked; possible for Yard stations. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Say what trains it | document only | fine | Scrapyard workshop hints; studio-new as a rule. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| See the queue, step in when you like | partly built | fine | Scrapyard fights; hold-to-repeat is designed, a turn strip and take-over toggle are studio-new. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Visible Caution Ring | partly built | fine | A Scrapyard companion or rival habit made visible; parked. | [code](rpgcore-concepts-code-2026-11-30.md) |

### Progression (22)

| Concept | Then | Tone | Possible home | Card |
|---|---|---|---|---|
| Earned Nicknames | built | reword | Scrapyard end-of-run card or gallery; not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Endings read from habits | partly built | reword | Scrapyard remembers give-or-keep choices; habit-based endings are studio-new. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Every stat finds a game | partly built | fine | Scrapyard events between fights as one-screen contests; studio-new there, parked elsewhere. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| First Finder | partly built | fine | Scrapyard lasting record, which already only grows; discovery credit not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Gifts between games, never gates | document only | fine | studio-wide, later, on shared saves; parked. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Journey Diary | built | fine | Scrapyard end of run on the web map, then the gallery; route replay not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Life stages with different gifts | partly built | reword | SlimeWorld already has stages and elder retirement; mentoring is studio-new. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Loser Learns Too | built | fine | Scrapyard keeps Scrap and parts after a loss by design; a consolation reward per fight was not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Playing is training | partly built | fine | parked; useful for SlimeWorld. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Practice goes stale, growth refreshes | partly built | fine | parked; breakthrough flash could mark Scrapyard pattern learning. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Push on or head home | document only | fine | Scrapyard road progress boxes; the design says play never takes collected things, so keep the meter and... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Restraint Badges | failed | fine | Scrapyard secret unlock conditions as data, or the tower game; set-based triggers exist in design,... | [code](rpgcore-concepts-code-2026-11-30.md) |
| Say what lasts | document only | reword | Scrapyard already separates run save and lasting record; use as a one-line header in each game design. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Standing you can name | document only | fine | SlimeWorld fealty and favours cover similar ground; Scrapyard beats (meet, trust, lost thing, change) are... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Systems arrive when needed | document only | fine | Scrapyard tutorial design already teaches one idea at a time and unlocks lessons as features open. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| The household book | document only | reword | Scrapyard Gallery character pages already hold met, beats and replay; descendant updates are studio-new... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| The lantern is the clock | document only | fine | an optional deep or dusk road in Scrapyard, where a lantern already appears in the story; studio-new as a... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Three appetites, one home | document only | fine | Scrapyard three motives design is related; keep as a review checklist. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Three Moves a Day | built | fine | Scrapyard map walking between runs; not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Two Ways Home | failed | reword | Scrapyard approved endings, or a "gather the pieces" side goal; no collect-to-leave counter found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Unlocks that need proof | document only | fine | Scrapyard workshop unlocks gated by areas cleared; area unlocking is designed already. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Wall of earlier heroes | partly built | reword | a Scrapyard playbill of past performances in the Gallery; studio-new. | [documents](rpgcore-concepts-documents-2026-11-30.md) |

### Story (13)

| Concept | Then | Tone | Possible home | Card |
|---|---|---|---|---|
| Bosses leave something with you | document only | reword | the Scrapyard design already has a stronger version (give back or keep after the bout). | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Design the mystery, not the answer | document only | fine | Scrapyard already has this (its lore design says the pieces never settle the open questions). | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Did the newcomer cause it | document only | reword | a Scrapyard question around the pilot's arrival and the rig; studio-new in this form. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Field notes that doubt themselves | document only | fine | Scrapyard area and Gallery descriptions (three lines of 36 characters); studio-new as a written style rule. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Lines by mood and topic | partly built | reword | Scrapyard dialogue design already does this more richly (story, situation, moment, character, theme). | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| One Deed, Five Tellers | partly built | reword | Scrapyard rumours and gallery notes, written ahead by hand; not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Pages that watch you grow | partly built | reword | Scrapyard run-count story targets and "rare remark after many runs"; designed already, the same-speaker... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Stances you reveal | built | reword | Scrapyard talks with a character at their change beat; the dialogue selector exists on a branch, revealed... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| The Fifth Reply | built | fine | Scrapyard character talks; not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| The hub asks about your journey | document only | fine | a Scrapyard Yard conversation or the final "ask the Arranger" scene quoting the record; studio-new as a... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| The light before the colours | partly built | reword | SlimeWorld already has a Void and a prismatic top tier; the story reaction is the part to bring. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| The way home you no longer want | document only | fine | Scrapyard already has related endings (stay, walk, answer); the always-visible object of the first goal is... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Words Open Replies | partly built | fine | Scrapyard lore pieces feeding the dialogue chooser; not found. | [code](rpgcore-concepts-code-2026-11-30.md) |

### Testing (10)

| Concept | Then | Tone | Possible home | Card |
|---|---|---|---|---|
| Check the world before play | failed | fine | Scrapyard map, lore and dialogue tests; line-length and coverage tests are designed. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Frame Budget Test | built | fine | Studio handheld host, with the real device as the final word; performance is measured, an automated budget... | [code](rpgcore-concepts-code-2026-11-30.md) |
| Look Without Touching | built | fine | Studio rules tests for every preview and legal-move call; not checked. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Odds Proven by Trials | built | fine | Studio balance tests; a balance tool exists. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Play leaves a manifest | partly built | fine | Scrapyard is designed to replay its cast from seed and record; a written manifest is studio-new. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Proof the Move | built | fine | Studio tests when logic moves into the shared engine; a related archive isolation test was reported. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Reward the New Move | partly built | fine | A "novelty" policy in the studio playtest bot; not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Road Variety Gate | built | fine | Studio map and road validator, applied to event kinds along a road; not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Test Saves Stay Apart | partly built | fine | Studio save tests, better done by giving tests their own storage; not checked. | [code](rpgcore-concepts-code-2026-11-30.md) |
| The floor only rises | failed | fine | studio already has affected-test selection and gates. | [documents](rpgcore-concepts-documents-2026-11-30.md) |

### Workflow (13)

| Concept | Then | Tone | Possible home | Card |
|---|---|---|---|---|
| A voice card per speaker | built | fine | Scrapyard cast table already records want and change; "never does / wishes" lines would be a studio-new... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Cheapest layer that can answer | partly built | fine | agent harness routing. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Close open questions in the spec | built | fine | studio directives and decision records; adopt as a template section. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Each demo gives something back | partly built | fine | studio shared-modules-by-default decision already says this. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Honest Placeholder | built | fine | Studio game registry and review checks; not checked. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Notes With a Use-By | partly built | fine | Developer tooling; parked. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Pay down one note per touch | document only | fine | parked; conflicts with keeping changes small. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Prompts that small models obey | built | fine | studio local-model prompts and harness briefs. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Retire with a map | built | fine | studio archive recovery index and isolation tests already exist. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Say how binding a page is | built | fine | studio design headers already say what wins on conflict; a binding level is a small addition. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Straight, sidestep, reframe | built | fine | planning step in the agent harness, for large choices only. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Toy first, engine second | built | fine | studio demo folders; add the "teaches / goes to" label. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Why Does This File Exist | partly built | fine | Developer tooling; parked. | [code](rpgcore-concepts-code-2026-11-30.md) |

### World (10)

| Concept | Then | Tone | Possible home | Card |
|---|---|---|---|---|
| A home that visibly grows | partly built | fine | the Scrapyard design already has the Yard filling as characters are freed. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Ages of a made-up past | document only | reword | an authoring worksheet for lore writers; never a runtime generator; studio-new and low priority. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Every people names it differently | document only | fine | Chimera Scrapyard lore pieces (what each brand or zone calls the same night or signal); studio-new, and it... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Hubs, roads and quiet ground | built | reword | SlimeWorld already has supply and pressure; parked for Scrapyard. | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Neutral because it is known | document only | fine | the Yard in Scrapyard (neutral ground, old objects that still work); the Yard exists in design, the old... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Place Sense Sheet | partly built | fine | Scrapyard areas and fight stages, soft text beside each place; not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Places that keep their scars | partly built | reword | Scrapyard stages that change after what happened there (a moved pile stays moved); the story rework... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Rug Ladder and One Rope | partly built | fine | A Scrapyard hidden place or a one-use "go home" item; not found. | [code](rpgcore-concepts-code-2026-11-30.md) |
| Six peoples, six borderlands | document only | fine | SlimeWorld already has a ringed region map with culture pairs; for Scrapyard, border locations where two... | [documents](rpgcore-concepts-documents-2026-11-30.md) |
| Treeline Watchers | partly built | fine | Chimera Scrapyard events on the web map; character beats already include a trust step, but no visible... | [code](rpgcore-concepts-code-2026-11-30.md) |
