# rpgCore: concepts salvaged from every document

A companion to the history, rendering, world generation and systems studies, 2026-11-30. It covers prose: Markdown, text, YAML and JSON from the full history
(2026-02-05 to 2026-09-13), including deleted and archived files. Nothing was checked out or run. Documents were
treated as data; agent prompts and rule files are summarised as ideas only.

How to read it:

- `sha:path` works with `git show sha:path` in the rpgCore history.
- "Status then" comes from the documents and from the earlier studies. "Built" never means verified by running.
- "Home today" names a place in the current studio. "Already has" means a design document or module with the same idea
  was seen; a design is not the same as shipped code, and each card says which.
- "Studio-new" means no equivalent turned up in the searches made (Scrapyard design documents, studio design-document
  keywords, engine folder names). It is not proof of absence.
- Old text is quoted sparingly. Write new words for anything that ships.

## World

### Every people names it differently
- Area: world
- Idea: One recurring event, ships falling from the sky, has a different name in each culture. One calls it a wonder, one calls it a return, traders call it new cargo, one will not speak of it, and one only smiles. The player learns what each group believes from the name alone.
- Why it is worth keeping: it gives a world history and disagreement in five short lines.
- Source: `ac0902c3:docs/WORLD.md`
- Status then: document only
- Home today: Chimera Scrapyard lore pieces (what each brand or zone calls the same night or signal); studio-new, and it fits the "pieces may disagree" lore rule already designed.
- Tone check: fine for all ages

### Field notes that doubt themselves
- Area: story
- Idea: Regions are described as a visitor's notes in very short lines: one physical fact, one habit of the locals, then a doubt. A friendly people share everything, "either generosity or strategy, possibly both". Nothing is explained and nothing is asserted that a newcomer could not have seen.
- Why it is worth keeping: it is a cheap, reusable voice that suits tiny screens and makes places feel lived in.
- Source: `ac0902c3:docs/WORLD.md`
- Status then: document only
- Home today: Scrapyard area and Gallery descriptions (three lines of 36 characters); studio-new as a written style rule.
- Tone check: fine for all ages (reword "feels wrong" passages to curious, not eerie)

### The scholar who stopped writing
- Area: characters
- Idea: A scholar led a dig to the lowest level sixty years ago, published nothing afterwards, still lives nearby and receives no visitors. The player finds the gap in the record before finding the person. The mystery is held by someone who chose silence.
- Why it is worth keeping: a locked door that is a person gives a long goal with no exposition.
- Source: `6f1cdf5e:docs/world/GDD/WORLD.md`
- Status then: document only
- Home today: a late Scrapyard hidden place or cataloguer who has stopped cataloguing; studio-new.
- Tone check: fine for all ages

### Design the mystery, not the answer
- Area: story
- Idea: The vision lists what pulls ships down, why home ground is neutral and what lies under it, and orders writers not to settle these. Clues accumulate and point somewhere. Answers are deliberately outside the shipped scope.
- Why it is worth keeping: it stops lore from flattening into a wiki.
- Source: `6f1cdf5e:docs/world/GDD/VISION.md`
- Status then: document only
- Home today: Scrapyard already has this (its lore design says the pieces never settle the open questions).
- Tone check: fine for all ages

### Neutral because it is known
- Area: world
- Idea: The home ground is safe by an agreement older than anyone's memory. Nobody enforces it and nobody breaks it. Earlier travellers left things there, mostly overgrown, some still working.
- Why it is worth keeping: it explains a safe hub in story terms and seeds it with finds.
- Source: `6f1cdf5e:docs/world/GDD/WORLD.md`
- Status then: document only
- Home today: the Yard in Scrapyard (neutral ground, old objects that still work); the Yard exists in design, the old agreement is studio-new.
- Tone check: fine for all ages

### Six peoples, six borderlands
- Area: world
- Idea: Six cultures sit round a hexagon with home in the middle. Each pair of neighbours makes a named wild zone with a mix of both natures, a danger level, a typical reward and its own encounter list. Opposite cultures form the sharpest rivalries, and the home capitals are visited, never conquered.
- Why it is worth keeping: a ring gives a whole map, its in-between places and its rivalries from one short table.
- Source: `6f1cdf5e:docs/reference/WORLD_BIBLE.md` ; `b2c39191:docs/engine/SDD/WORLD_SYSTEMS.md`
- Status then: document only for the zones; culture data partly built
- Home today: SlimeWorld already has a ringed region map with culture pairs; for Scrapyard, border locations where two part brands mix would be studio-new.
- Tone check: fine for all ages

### The light before the colours
- Area: story
- Idea: A seventh kind is what existed before the six split, shown as all colours at once. The others fear it because it reminds them of what they lost. It cannot be found in the wild, only raised at home over many generations, and its arrival brings envoys.
- Why it is worth keeping: it makes the rarest creature a story event as well as a collection goal.
- Source: `6f1cdf5e:docs/reference/WORLD_BIBLE.md`
- Status then: partly built (a rare tier existed; world reactions did not)
- Home today: SlimeWorld already has a Void and a prismatic top tier; the story reaction is the part to bring.
- Tone check: needs rewording (drop prejudice-by-guilt phrasing; keep "they remember being one")

### Hubs, roads and quiet ground
- Area: world
- Idea: The map is a graph: permanent home nodes, supply roads, and a few nodes nobody can take that act as buffers. A group stretched too far from its heart starts to weaken, and losing the heart stuns it for a while before it can recover.
- Why it is worth keeping: three node roles and one distance rule produce readable territory drama.
- Source: `39b8a34b:docs/engine/SDD/CONQUEST_TERRITORY.md` ; `6f1cdf5e:docs/world/GDD/WORLD.md`
- Status then: built in standalone demos; not wired to a game
- Home today: SlimeWorld already has supply and pressure; parked for Scrapyard.
- Tone check: needs rewording (spreading colours or lights rather than conquest)

### A map that explains itself
- Area: interface
- Idea: Each map state has its own look: active edges glow, settled ground dims, a heart node wears a ring, cut-off ground gets a warning wash, a stunned group blinks slowly. In dungeons, rooms next to known rooms show as faint shapes, and visited, cleared, special and current rooms each differ.
- Why it is worth keeping: the player reads the situation without a legend.
- Source: `39b8a34b:docs/engine/SDD/CONQUEST_TERRITORY.md` ; `2af3196b:docs/reference/DUNGEON_DESIGN.md`
- Status then: partly built (demos); room states mostly document only
- Home today: the Scrapyard web map (heard of, seen, cleared, secret); the web map is designed, this state-by-state look list is a useful addition.
- Tone check: fine for all ages (keep blinking within the flash limit)

### Places that keep their scars
- Area: world
- Idea: Every map node is a persistent place with a founder, a current owner, morale, a history log and its own layout from a stored seed. Fighting there again happens on the same ground, with marks from last time and whatever was built since. The goal stated is that players remember a place by name.
- Why it is worth keeping: a little saved state per place turns repeat visits into memories.
- Source: `6f1cdf5e:docs/world/GDD/COLONY_SYSTEM.md` ; `92ca5d8d:archive/legacy_docs_2026/COLONY_SYSTEM.md`
- Status then: partly built (named units and trust); layouts and buildings document only
- Home today: Scrapyard stages that change after what happened there (a moved pile stays moved); the story rework already does this once, a general rule is studio-new.
- Tone check: needs rewording (scars become changes: patched, painted, rearranged)

### Factions with seams
- Area: characters
- Idea: A rival group is not one wall. Some of its settlements are eager, some are tired of fighting, and some on the border are needy enough to trade with outsiders. Finding the soft spots is a strategy of its own.
- Why it is worth keeping: it lets the same opposition offer both a contest and a friendship.
- Source: `6f1cdf5e:docs/world/GDD/COLONY_SYSTEM.md`
- Status then: document only
- Home today: Scrapyard brands or zones with scripted, wavering and friendly members; the wake-from-script theme already supports it.
- Tone check: needs rewording (no war vocabulary)

### Ages of a made-up past
- Area: world
- Idea: World history is a list of ten ages, each with a theme, an intensity, a handful of event words and which groups it touched: founding, growth, conflict, sickness, recovery, rule, decline, ruin, mystery, present. The player arrives in the last one.
- Why it is worth keeping: it is a quick writer's scaffold for lore that feels layered.
- Source: `99a49529:MASTER_SEED.md`
- Status then: document only (no code read the file)
- Home today: an authoring worksheet for lore writers; never a runtime generator; studio-new and low priority.
- Tone check: needs rewording (remove plague and war ages)

### The world turns overnight
- Area: events
- Idea: Nothing on the world map moves while the player works at home. At day's end one step resolves borders, supplies, trust and departures, and the morning shows what changed. A few lines of non-mechanical news can accompany it.
- Why it is worth keeping: a single predictable tick is easy to understand, test and save.
- Source: `6f1cdf5e:docs/world/GDD/SYSTEMS_MAP_DESIGN.md` ; `92ca5d8d:archive/legacy_docs_2026/MILESTONES.md`
- Status then: partly built (an end-day step existed in one demo)
- Home today: a between-runs news line in the Scrapyard Yard; studio-new there.
- Tone check: fine for all ages

## Story

### The way home you no longer want
- Area: story
- Idea: A stranded pilot starts with one goal, gathering parts to leave. Each system makes home richer until leaving becomes a real choice, with both answers honoured. The broken ship stays in view the whole time as the reminder of the first goal.
- Why it is worth keeping: it is an arc the player feels through play, not through cutscenes.
- Source: `e49f405d:docs/world/GDD/NARRATIVE_ARC.md` ; `6f1cdf5e:docs/reference/WORLD_BIBLE.md`
- Status then: document only (one rough departure ending in a demo)
- Home today: Scrapyard already has related endings (stay, walk, answer); the always-visible object of the first goal is studio-new.
- Tone check: fine for all ages

### Systems arrive when needed
- Area: progression
- Idea: The opening chains needs: the repair needs scrap, scrap needs going out, going out needs a helper, more helpers need more room. Each system appears because the last one asked for it, and the first session has exactly one companion.
- Why it is worth keeping: the tutorial becomes the plot.
- Source: `6f1cdf5e:docs/world/GDD/SYSTEMS_MAP_DESIGN.md`
- Status then: document only
- Home today: Scrapyard tutorial design already teaches one idea at a time and unlocks lessons as features open.
- Tone check: fine for all ages

### Did the newcomer cause it
- Area: story
- Idea: Trouble between the cultures flares around the time of the crash. One group blames the visitor, and the truth is never made certain: the visitor did not start it but may have sped it up.
- Why it is worth keeping: gentle, unresolved responsibility gives choices weight without a villain.
- Source: `6f1cdf5e:docs/reference/WORLD_BIBLE.md`
- Status then: document only
- Home today: a Scrapyard question around the pilot's arrival and the rig; studio-new in this form.
- Tone check: needs rewording (keep it a mix-up, not an accusation of harm)

### Stances you reveal
- Area: story
- Idea: In a conversation the player never picks a mood from a menu; the opening reply reveals one of five stances and the talk follows that stream. Each stream has one surprising meeting point, and one odd reply per turn can drift the talk toward a warmer stream. All streams end on the same picture with a different closing thought.
- Why it is worth keeping: it gives replay value and consequence at the cost of a small, bounded script (about twenty beats).
- Source: `9b6e3478:src/apps/last_appointment/data/STORY_BIBLE.md` ; `d289ca61:assets/demos/last_appointment/appointment.json`
- Status then: built (data complete; the scene's input path was faulty at the end)
- Home today: Scrapyard talks with a character at their change beat; the dialogue selector exists on a branch, revealed stances are studio-new.
- Tone check: needs rewording (structure is fine; the old script is about death)

### Five kinds of answer
- Area: interface
- Idea: Each turn offers a kind answer, a plain one, a firm one, a sharp one and a wild one that lets something slip. The wild one is often an action or a pause instead of a line. The player learns the pattern and starts to look for the slip.
- Why it is worth keeping: a fixed shape speeds both writing and reading.
- Source: `9b6e3478:src/apps/last_appointment/data/STORY_BIBLE.md`
- Status then: built
- Home today: Scrapyard replies, trimmed to two or three for the handheld; studio-new as a writing frame.
- Tone check: needs rewording (replace "bad" and "ugly" with firm and sharp, never cruel)

### The room gets brighter
- Area: audio-visual
- Idea: The talk begins in a dark room that lightens a step with every beat and ends nearly white. No line mentions it. A closing remark may let the player notice that both speakers have.
- Why it is worth keeping: one number per beat shows closeness with no words and almost no art.
- Source: `9b6e3478:src/apps/last_appointment/data/STORY_BIBLE.md` ; `d289ca61:assets/demos/last_appointment/appointment.json`
- Status then: built (brightness stored per beat)
- Home today: Scrapyard stage lighting during talks, or stage palettes warming as a character wakes; studio-new (stages already have colour looks).
- Tone check: fine for all ages

### A voice card per speaker
- Area: workflow
- Idea: Each main speaker gets a few sentences saying how they talk, what they never do, what they sometimes wish they could do, and what stays unsaid between them. The rule "names are never spoken" is written down with the reason.
- Why it is worth keeping: it keeps many writers or agents in one voice.
- Source: `9b6e3478:src/apps/last_appointment/data/STORY_BIBLE.md`
- Status then: built (guided the dialogue data)
- Home today: Scrapyard cast table already records want and change; "never does / wishes" lines would be a studio-new column.
- Tone check: fine for all ages

### Lines by mood and topic
- Area: story
- Idea: Spoken lines are banked in a grid of attitude (hostile, friendly and so on) by topic (greeting, question, trade, help). A character's standing picks the row, the player's action picks the column.
- Why it is worth keeping: a grid shows missing coverage at a glance and is easy to test.
- Source: `99a49529:MASTER_SEED.md`
- Status then: partly built (banks described and vectorised; use not verified)
- Home today: Scrapyard dialogue design already does this more richly (story, situation, moment, character, theme).
- Tone check: needs rewording (old hostile lines are threats)

### Pages that watch you grow
- Area: story
- Idea: Short story pages unlock at one, five and ten successful runs. The same mentor appears in each, first welcoming, then pleased you have become predictable, then plainly studying you, while the hero's own memory blurs. Each page is under 120 words.
- Why it is worth keeping: three small pages show a relationship changing across many runs.
- Source: `f47a26b9:archive/stories/seasoned_scout.md` ; `9e0f5da4:archive/stories/veteran_pilot.md`
- Status then: partly built (a fourth page was referenced and never written)
- Home today: Scrapyard run-count story targets and "rare remark after many runs"; designed already, the same-speaker progression is a handy pattern.
- Tone check: needs rewording (clones and soul-trading are too dark)

### A slip from the repair bench
- Area: events
- Idea: Coming back from a failed run produces a one-line recovery note with the attempt number and a dry piece of advice drawn from what went wrong. Successful runs also pay out, and the story page shown depends on how much was carried and how much power was left.
- Why it is worth keeping: a lost run still gives something specific and a bit funny.
- Source: `ed71389d:src/assets/locker.json` ; `92ca5d8d:archive/legacy_docs_2026/SYSTEM_MANUAL.md`
- Status then: partly built
- Home today: Scrapyard "falling sends you to the yard, where someone has noticed"; designed, a mechanic's ticket naming the broken part would be studio-new.
- Tone check: needs rewording (a repair ticket, not a medical log)

### Reviews after the show
- Area: events
- Idea: After a win the game writes a short headline and one sentence from the creature's best trait and the course it raced on, files it under that creature, and marks it legendary after repeated wins. The collection of clippings becomes its biography.
- Why it is worth keeping: cheap templates give each companion a personal scrapbook.
- Source: `fc6dddd2:data/narratives.json`
- Status then: built then deleted (output shows duplicates and a placeholder event name)
- Home today: Scrapyard Gallery character pages as playbill notices, fitting the stage theme; studio-new.
- Tone check: fine for all ages

### Cues, marks and a stagehand
- Area: events
- Idea: A scene is a script of acts, each with a mark for the actor to reach, a line of description, mood tags and a named cue. A director only watches for the actor to arrive, then fires the cue; a separate stagehand swaps scenery and starts effects with set durations. A new story is a new script on the same crew.
- Why it is worth keeping: it is a small, data-driven way to stage set pieces, and it is already in theatre language.
- Source: `c4fac52f:THEATER_ARCHITECTURE_FINAL.md` ; `7f86d574:USER_MANUAL_DIRECTOR_HUD.md`
- Status then: partly built, then deleted (demo scripts only)
- Home today: Scrapyard act openings, boss "big number" entrances and intermissions as YAML cue sheets; the musical theme is designed, a cue format is studio-new.
- Tone check: fine for all ages

### The hub asks about your journey
- Area: story
- Idea: A central figure sits at the crossroads between modes and talks with the player, building questions from everything they did elsewhere. The dialogue system reads the saved history instead of a fixed script.
- Why it is worth keeping: it gives history a voice and a reason to come home.
- Source: `3d4a3fc3:docs/reference/THE_LIVING_WORLD.md`
- Status then: document only
- Home today: a Scrapyard Yard conversation or the final "ask the Arranger" scene quoting the record; studio-new as a mechanism.
- Tone check: fine for all ages

## Characters

### Trust is earned differently
- Area: characters
- Idea: Each group values something else: one respects shown strength, one keeps faith with those who keep agreements, one warms only to patience. The same act can raise one score and lower another, and each loss has a named cause.
- Why it is worth keeping: players learn people by how they react.
- Source: `92ca5d8d:archive/legacy_docs_2026/VISION.md`
- Status then: partly built (one trust score with named causes)
- Home today: Scrapyard characters' trust beat, conditions per character; Lost Things conditions already do part of this.
- Tone check: needs rewording ("lost through mercy" should become "wants a real match")

### Knowledge you can give away
- Area: economy
- Idea: The outsider's special resource is know-how, gained by watching and surviving, spent on improvements for whoever receives it. Sharing builds trust but uses it up; keeping it keeps you strong and alone.
- Why it is worth keeping: it makes generosity a real resource choice.
- Source: `92ca5d8d:archive/legacy_docs_2026/VISION.md`
- Status then: document only
- Home today: Scrapyard patterns taught by returning body pieces; related design exists, a spendable teaching resource is studio-new.
- Tone check: fine for all ages

### Friends who cross over
- Area: characters
- Idea: Named members of other groups track sympathy shaped by what they witness: rescue, mercy, sharing, abandonment. Past a threshold, an end-of-day roll may bring them over, keeping their own style. Every change writes a readable history line.
- Why it is worth keeping: recruitment becomes the result of conduct, with a visible reason.
- Source: `6f1cdf5e:docs/world/GDD/COLONY_SYSTEM.md` ; `92ca5d8d:archive/legacy_docs_2026/VISION.md`
- Status then: partly built
- Home today: Scrapyard freed characters moving to the Yard; designed already through returns and choices. Keep the readable history line.
- Tone check: needs rewording ("joins you", never "defects")

### Nature first, then life
- Area: characters
- Idea: A creature's temperament comes straight from its heritage, so no extra genes are needed. A short list of lived events nudges it by small amounts, capped so a whole life shifts a trait only a little. It is re-read when behaviour changes, not every frame.
- Why it is worth keeping: individuality at scale for a few bytes per creature.
- Source: `b2c39191:docs/world/GDD/PERSONALITY_SPECIFICATION.md`
- Status then: partly built (derivation only; experience system never built)
- Home today: SlimeWorld creatures, or Scrapyard bots whose habits come from parts worn; studio-new.
- Tone check: fine for all ages

### Idle habits tell who they are
- Area: characters
- Idea: Left alone, the bold approach others, the curious drift to the edges, the patient sit by food, the careful stay near friends, loners keep apart and sociable ones cluster. No scripted scenes are needed for a crowded home to feel alive.
- Why it is worth keeping: it is high charm for very little data.
- Source: `b2c39191:docs/world/GDD/PERSONALITY_SPECIFICATION.md`
- Status then: partly built (wandering and cursor following existed)
- Home today: freed characters in the Scrapyard Yard each with one idle habit; the filling Yard is designed, idle habits are studio-new.
- Tone check: fine for all ages (reword "claims space")

### Who you bring changes the room
- Area: characters
- Idea: Taking a particular companion into a talk changes how the hosts react: one raises tension, one smooths things over, a rare one makes everyone stop. Their own manner shows too, forward, guarded, chatty or sparing with words.
- Why it is worth keeping: team choice matters outside combat.
- Source: `b2c39191:docs/world/GDD/PERSONALITY_SPECIFICATION.md`
- Status then: document only
- Home today: Scrapyard worn-part and brand-set situation lines already cover the part version; companion presence is studio-new.
- Tone check: fine for all ages

### Auditions and form
- Area: characters
- Idea: A newly noticed performer can be watched in a trial before joining. Their asking price follows their record, they suit some frames better than others, and a scout announces fresh talent.
- Why it is worth keeping: "audition" is a theatre-shaped way to preview a character before committing.
- Source: `cfaae0e2:README_PILOT_ROSTER.md`
- Status then: partly built, then deleted
- Home today: a Scrapyard intermission or Yard rehearsal bout to try a part or ally; studio-new.
- Tone check: fine for all ages (drop hiring fees if wished)

## Creatures and breeding

### Looks are the inheritance
- Area: creatures and breeding
- Idea: Appearance is computed from the genome: body proportions, colours, pattern type and density, wobble, eyes and rare effects. Each culture sets ranges, not fixed values, so family lines drift into new varieties the player can name.
- Why it is worth keeping: unlimited variety with no per-creature art.
- Source: `6f1cdf5e:docs/world/GDD/VISION.md` ; `6f1cdf5e:docs/world/GDD/VISUAL_EXPRESSION_SPECIFICATION.md`
- Status then: built (drawn creatures); naming of varieties document only
- Home today: the studio already has procedural creature drawing (shape and paper-doll modules); player-named varieties are studio-new.
- Tone check: fine for all ages

### Names for every kind of mix
- Area: creatures and breeding
- Idea: A mix is named by its shape on the culture ring: pure, neighbours, opposites, one-apart, three, four, five with one missing, and all six. Each class has its own perk and look: smooth blend for neighbours, a hard seam for opposites, soft edges in between, shimmer near the top. Each neighbouring pair also gets its own proper name.
- Why it is worth keeping: players can read ancestry at a glance and always know the next thing to collect.
- Source: `b2c39191:docs/world/GDD/GENETICS_SPECIFICATION.md` ; `6f1cdf5e:docs/world/GDD/VISUAL_EXPRESSION_SPECIFICATION.md`
- Status then: partly built (neighbour table wrong in code; hybrids lost on save)
- Home today: Scrapyard part sets mixing brands (matched, friendly pair, clashing pair, patchwork) with visible seams; SlimeWorld already has tiers.
- Tone check: needs rewording ("two natures at war" becomes "two natures arguing")

### Defined by what is missing
- Area: creatures and breeding
- Idea: A creature carrying all heritages but one is nearly complete, and the gap shows as one absent colour and its only weakness. Others in the world notice the absence.
- Why it is worth keeping: an almost-complete set is a stronger goal than another bonus.
- Source: `b2c39191:docs/world/GDD/GENETICS_SPECIFICATION.md`
- Status then: partly built
- Home today: a Scrapyard near-complete body with one empty socket that characters remark on; studio-new.
- Tone check: fine for all ages

### Throwbacks with a paper trail
- Area: creatures and breeding
- Idea: Hidden traits can skip generations and resurface, and each unusual change records the generation it happened in. A player looking at an odd creature can open its family record and see why.
- Why it is worth keeping: surprise that can be explained feels like discovery.
- Source: `b2c39191:docs/world/GDD/GENETICS_SPECIFICATION.md`
- Status then: partly built (parents and mutations existed; not saved properly)
- Home today: SlimeWorld breeding; for Scrapyard, a part's list of past wearers is already the "memory" mark.
- Tone check: fine for all ages

### Life stages with different gifts
- Area: progression
- Idea: A companion moves through six stages that open and close abilities: the young stay home and learn fastest, the adult travels, the veteran teaches those nearby, the elder is best kept home and holds a place in the household book. Heritage class changes the pace of each stage.
- Why it is worth keeping: older companions stay valuable in a new way.
- Source: `b2c39191:docs/world/GDD/LIFECYCLE_SPECIFICATION.md`
- Status then: partly built (stages and gates; teaching and book document only)
- Home today: SlimeWorld already has stages and elder retirement; mentoring is studio-new.
- Tone check: needs rewording (retirement and farewells, no death stage)

### The household book
- Area: progression
- Idea: Every companion who reaches the top stage earns a permanent page: name, family, notable trips, friends and offspring. Pages update when descendants do well, and lessons they taught linger for a while.
- Why it is worth keeping: it keeps affection alive after someone stops being used.
- Source: `b2c39191:docs/world/GDD/LIFECYCLE_SPECIFICATION.md`
- Status then: document only
- Home today: Scrapyard Gallery character pages already hold met, beats and replay; descendant updates are studio-new and fit SlimeWorld better.
- Tone check: needs rewording

### The one that was yours
- Area: events
- Idea: A creature you raised can turn up as an encounter in another mode. Meeting it drops a personal keepsake with a short line saying it was once yours. Related touches: your earlier choices change what a later place shows you.
- Why it is worth keeping: it is a strong emotional beat built from data the game already has.
- Source: `3d4a3fc3:docs/reference/THE_LIVING_WORLD.md` ; `25af905e:docs/DESIGN_NOTES_SESSION.md`
- Status then: document only
- Home today: a Scrapyard rival wearing a part you traded or gave back, greeting you with it; wear-their-part lines are designed, the reverse is studio-new.
- Tone check: fine for all ages ("beating them" becomes "after the bout")

### Capped fame
- Area: creatures and breeding
- Idea: Past winners get a better chance of passing traits on, a fixed step per win, with a hard cap so one champion cannot take over the whole line. The step used was a tenth per win, never more than double.
- Why it is worth keeping: reward success while protecting variety.
- Source: `e29dde25:docs/guides/README_EXECUTION.md`
- Status then: built then deleted (evolved pilots)
- Home today: breeding or part-drop weighting in any studio collector; studio-new, parked.
- Tone check: fine for all ages

### Learned moves get names
- Area: creatures and breeding
- Idea: Behaviour that works repeatedly is saved as a named technique with the situation that triggers it and how often it succeeded. A shared library lets newcomers pick it up, and the name is built from range, motion and action.
- Why it is worth keeping: invisible learning becomes something a player can see and collect.
- Source: `48e05e02:src/dgt_engine/foundation/persistence/knowledge_library.json`
- Status then: partly built (fifteen recorded techniques)
- Home today: Scrapyard parts remembering a signature move from a former wearer; studio-new (no on-device learning needed, author the names).
- Tone check: fine for all ages

## Combat and activities

### Heritage leans, gear decides
- Area: combat
- Idea: What a creature is sets its strengths; what it carries sets its job. The same gentle creature is a healer with a staff and a wall with armour, and the same creature must work in every mode.
- Why it is worth keeping: it keeps collection and loadout as two separate pleasures.
- Source: `df2ec1b2:docs/engine/GDD/CULTURE_COMBAT.md` ; `6f1cdf5e:docs/engine/GDD/CONSTITUTION.md`
- Status then: partly built (equipment never arrived)
- Home today: Scrapyard already has this (moves come from equipped parts).
- Tone check: fine for all ages

### Advantage with a reason
- Area: combat
- Idea: Each matchup has a one-line physical reason, such as roots cracking stone or wind wearing down ice, and the bonus is modest. One rare kind sits outside the wheel with no weakness and no edge. Mixed heritage blends the bonuses instead of hard counters.
- Why it is worth keeping: a child remembers a reason far better than a table.
- Source: `6f1cdf5e:docs/engine/SDD/STAT_SYSTEM.md` ; `df2ec1b2:docs/engine/GDD/CULTURE_COMBAT.md`
- Status then: partly built (two documents and the code disagree)
- Home today: Scrapyard brand matchups if added; the studio has a shared wheel-relation module, reason lines are studio-new.
- Tone check: fine for all ages

### Shape says stat, hat says job
- Area: combat
- Idea: In a tiny auto-battle, body shape shifts the numbers (sturdy, quick or even) and headgear gives the role (striker, guard, mender). Guards can draw attention and menders heal more when an ally is badly hurt.
- Why it is worth keeping: two visible choices cover a whole squad system on a small screen.
- Source: `b9dc98f7:SPEC.md` ; `cb1cb39f:PLAN.md`
- Status then: partly built
- Home today: Scrapyard silhouette language for head part as role hint; related to part sets, otherwise parked.
- Tone check: fine for all ages

### Same map, other verb
- Area: combat
- Idea: A place is defended with placed helpers who act by temperament, and taken back with a turn-based squad on the same ground. Which mode appears depends on whether you are holding or pushing.
- Why it is worth keeping: one set of stages serves two ways of playing.
- Source: `6f1cdf5e:docs/world/GDD/SYSTEMS_MAP_DESIGN.md` ; `e884b8d4:docs/phase3/FEATURE_SPEC.md`
- Status then: failed (tower mode could not play in code; grid mode document only)
- Home today: parked.
- Tone check: fine for all ages

### A rival with a lookahead
- Area: combat
- Idea: A computer opponent predicts the ball some ticks ahead, switches between attack, guard and middle play, and aims. Its personality is just those thresholds, the lookahead length and its timing window. It is not fenced in by artificial limits.
- Why it is worth keeping: four numbers give clearly different rivals.
- Source: `39b8a34b:docs/engine/SDD/SLIME_AI_BEHAVIOR.md` ; `39b8a34b:docs/engine/SDD/SUMO_PHYSICS.md`
- Status then: built in a standalone ball-game demo; not in the main game
- Home today: Scrapyard rival styles (how far ahead a bot plans, when it blocks); studio-new as data.
- Tone check: fine for all ages

### Every stat finds a game
- Area: progression
- Idea: Many small contests reuse existing stats: pushing ring, hold the hill, bowling, hurdles, climbing, net ball, mixed relay, solo time trial against a ghost, and an appreciation show judged on looks only. The question becomes "what is this one good at", never "is it good".
- Why it is worth keeping: it gives every creature a home with no new core rules.
- Source: `6f1cdf5e:docs/agent_memory.md`
- Status then: partly built (ring and race scenes; the ring compared stats only)
- Home today: Scrapyard events between fights as one-screen contests; studio-new there, parked elsewhere.
- Tone check: fine for all ages ("beauty contest" becomes a showcase)

### Playing is training
- Area: progression
- Idea: Growth comes from doing the activity, not from a stat screen, and each activity is labelled with what it builds. Companions can also practise on their own while the player does something else.
- Why it is worth keeping: the player always knows why a number moved.
- Source: `6f1cdf5e:docs/world/GDD/SYSTEMS_MAP_DESIGN.md` ; `6f1cdf5e:docs/engine/SDD/STAT_SYSTEM.md`
- Status then: partly built (awards written, never connected)
- Home today: parked; useful for SlimeWorld.
- Tone check: fine for all ages

### Practice goes stale, growth refreshes
- Area: progression
- Idea: Repeating the same training yields gently less, with a floor. Reaching a new stage restores full learning and is shown as a real event with before and after. Now and then a breakthrough doubles the gain with a flash and a shout.
- Why it is worth keeping: it creates rhythm and variety without a hard cap.
- Source: `6f1cdf5e:docs/engine/SDD/STAT_SYSTEM.md`
- Status then: partly built (unwired)
- Home today: parked; breakthrough flash could mark Scrapyard pattern learning.
- Tone check: fine for all ages

### Size changes the road
- Area: combat
- Idea: Body size sets weight, which changes hop rhythm, distance and how mud, water, rock and pushable blocks behave. Light and heavy builds each have ground where they shine, so the course drives the pick.
- Why it is worth keeping: one trait produces readable trade-offs against terrain.
- Source: `6f1cdf5e:docs/agent_memory.md`
- Status then: partly built
- Home today: Scrapyard frame weight against stage floors (ice, grating, sand); studio-new.
- Tone check: fine for all ages

### Suspense dice
- Area: audio-visual
- Idea: A roll spins fast, stutters through four decoy faces, lands with a bounce and ring, then settles with a fading glow, with special treatment for the best and worst face. The result is known to the game at once but shown only on landing.
- Why it is worth keeping: a precise, short timing table that makes chance feel fair and exciting.
- Source: `df2ec1b2:docs/engine/SDD/DICE_VISUALIZER.md`
- Status then: built (shared widget, little used)
- Home today: Scrapyard chance events and hit-odds reveals; studio-new.
- Tone check: fine for all ages (soften the failure label)

### See the queue, step in when you like
- Area: interface
- Idea: Fights can run by themselves at a readable pace, with a strip showing the next few actors that reorders when speed changes. One button pauses and hands the current actor to the player; the same button hands it back.
- Why it is worth keeping: watching and steering live in one screen.
- Source: `92ca5d8d:archive/legacy_docs_2026/ROADMAP.md` ; `b9dc98f7:SPEC.md`
- Status then: partly built (auto battle only)
- Home today: Scrapyard fights; hold-to-repeat is designed, a turn strip and take-over toggle are studio-new.
- Tone check: fine for all ages

### Bosses leave something with you
- Area: story
- Idea: Each floor's big opponent stands for an idea such as endurance or greed, teaches one pattern and drops a reward. It ends with a line saying you now carry its memory instead of a victory fanfare.
- Why it is worth keeping: a win becomes a story beat.
- Source: `2af3196b:docs/reference/DUNGEON_DESIGN.md`
- Status then: document only
- Home today: the Scrapyard design already has a stronger version (give back or keep after the bout).
- Tone check: needs rewording

### Weight you can feel
- Area: combat
- Idea: Picking up salvage costs power and adds mass that slows acceleration, and the controls and screen show it at once. Greed has an immediate, physical price before the run is scored.
- Why it is worth keeping: it makes "one more piece" a felt decision.
- Source: `92ca5d8d:archive/legacy_docs_2026/SYSTEM_MANUAL.md`
- Status then: partly built
- Home today: parked; possible for a heavy part in Scrapyard.
- Tone check: fine for all ages

### Fair start circle
- Area: combat
- Idea: New hazards never appear inside a circle round the player. The game retries a limited number of times and then falls back to a screen edge, and this is a written, tested promise.
- Why it is worth keeping: it removes cheap hits and is easy to test.
- Source: `92ca5d8d:archive/legacy_docs_2026/adr/ADR_202_SAFE_HAVEN_SPAWNING_ALGORITHM.md`
- Status then: built
- Home today: any studio action game; parked.
- Tone check: fine for all ages

## Progression and economy

### One road for every outing
- Area: events
- Idea: Racing, digging, gathering, trading, story errands and contests are one system: send a team down a road. The zone type decides rules, useful stats, risk, duration and what comes back, and temperament gently suggests who should go.
- Why it is worth keeping: one data table adds new kinds of outing without new engines.
- Source: `6f1cdf5e:docs/world/GDD/SYSTEMS_MAP_DESIGN.md`
- Status then: failed (could not start or finish from the app)
- Home today: SlimeWorld already has dispatch; Scrapyard roads and events are the related design.
- Tone check: needs rewording (no permanent loss)

### Hands-on, review, or leave it
- Area: interface
- Idea: Every major system offers full control, set-preferences-then-review, or strategy-only. No kind of player hits a wall made of a system they dislike. Occasional nudges invite them into another system and create stories, never failure states.
- Why it is worth keeping: it is the clearest accessibility rule in the whole history.
- Source: `6f1cdf5e:docs/world/GDD/SYSTEMS_MAP_DESIGN.md`
- Status then: document only
- Home today: Scrapyard options such as auto-pick moves or auto salvage; hold to repeat and a skippable tutorial are already designed.
- Tone check: fine for all ages

### Three appetites, one home
- Area: progression
- Idea: Makers, expanders and wanderers each get a complete path: improving the team, widening the world, and getting to know people. Each path pays something into home that the others can use.
- Why it is worth keeping: a quick test for whether a new feature serves someone and connects.
- Source: `6f1cdf5e:docs/world/GDD/SYSTEMS_MAP_DESIGN.md` ; `b2c39191:docs/engine/SDD/ECS_MDA_BRIDGE.md`
- Status then: document only
- Home today: Scrapyard three motives design is related; keep as a review checklist.
- Tone check: fine for all ages

### Endings read from habits
- Area: progression
- Idea: Hidden tallies for taking, uniting and quietly leaving follow what the player does, shifting freely until late in the game. The ending follows conduct, not a final menu, and each ending has its own closing line.
- Why it is worth keeping: choices feel owned.
- Source: `92ca5d8d:archive/legacy_docs_2026/MILESTONES.md` ; `92ca5d8d:archive/legacy_docs_2026/VISION.md`
- Status then: partly built (one rough ending)
- Home today: Scrapyard remembers give-or-keep choices; habit-based endings are studio-new.
- Tone check: needs rewording (no conquest ending)

### Standing you can name
- Area: progression
- Idea: Each group has a short ladder: unknown, neutral, noticed, trusted, allied. Every step opens a specific thing: a recruit, an item, a resource or a new talk.
- Why it is worth keeping: words and unlocks are clearer than a bar.
- Source: `6f1cdf5e:docs/world/GDD/SYSTEMS_MAP_DESIGN.md`
- Status then: document only
- Home today: SlimeWorld fealty and favours cover similar ground; Scrapyard beats (meet, trust, lost thing, change) are the same shape.
- Tone check: fine for all ages

### Scrap could fix the ship
- Area: economy
- Idea: The material gathered for the escape is the same material that improves home. The game says the ship could now be fixed and lets the player choose where the pile goes.
- Why it is worth keeping: the central story choice lives inside the economy.
- Source: `6f1cdf5e:docs/world/GDD/SYSTEMS_MAP_DESIGN.md`
- Status then: document only
- Home today: Scrapyard scrap currency (designed) spent on the Yard against a story goal; the dual use is studio-new.
- Tone check: fine for all ages

### Three flows, three feelings
- Area: economy
- Idea: Coin moves between everything, salvage builds slowly, and food is used up and limits how many companions you can keep busy. Each has one main source tied to a culture.
- Why it is worth keeping: each resource has a job a player can say in one sentence.
- Source: `6f1cdf5e:docs/world/GDD/SYSTEMS_MAP_DESIGN.md` ; `92ca5d8d:archive/legacy_docs_2026/VISION.md`
- Status then: partly built
- Home today: parked; Scrapyard chose a single currency, which suits all ages better.
- Tone check: needs rewording (no starving armies)

### The lantern is the clock
- Area: progression
- Idea: One lantern lights one floor and burns all the time, so there is no stalling; running out brings penalties, and leaving early saves it. Carrying more lanterns is the main lasting upgrade, and bigger ones can only be bought after proving yourself deeper.
- Why it is worth keeping: forward pressure and long-term progress in one friendly object.
- Source: `b2c39191:docs/world/GDD/DUNGEON_CRAWLER_DESIGN.md` ; `b2c39191:docs/world/GDD/RPG_SYSTEMS_DESIGN.md`
- Status then: document only
- Home today: an optional deep or dusk road in Scrapyard, where a lantern already appears in the story; studio-new as a mechanic.
- Tone check: fine for all ages (dim light, not menace)

### Push on or head home
- Area: progression
- Idea: A floor shows how much has been explored as a simple row of boxes. The player weighs pushing deeper with an unbanked haul against going home safe. No hunger timer is added.
- Why it is worth keeping: information, not nagging, drives the decision.
- Source: `b2c39191:docs/world/GDD/DUNGEON_CRAWLER_DESIGN.md`
- Status then: document only
- Home today: Scrapyard road progress boxes; the design says play never takes collected things, so keep the meter and drop the loss.
- Tone check: fine for all ages

### Unlocks that need proof
- Area: progression
- Idea: Points from each run buy lasting upgrades, but the stronger ones only appear after a deeper floor has been cleared once. Replaying the first floor cannot buy everything.
- Why it is worth keeping: prevents grinding without walls.
- Source: `b2c39191:docs/world/GDD/RPG_SYSTEMS_DESIGN.md`
- Status then: document only
- Home today: Scrapyard workshop unlocks gated by areas cleared; area unlocking is designed already.
- Tone check: fine for all ages

### Better, worse, or different
- Area: interface
- Idea: Comparing a find with what you wear gives one word: better, worse or different. The player sees only the change, not two columns of numbers.
- Why it is worth keeping: readable by a young player on a handheld.
- Source: `2af3196b:docs/reference/DUNGEON_DESIGN.md`
- Status then: document only
- Home today: Scrapyard part swap screen; studio-new.
- Tone check: fine for all ages

### Packing by shape
- Area: interface
- Idea: The bag is a grid and items are shapes that must fit. Upgrades add rows or columns, and the same grid can serve as a cargo hold in another mode.
- Why it is worth keeping: inventory becomes a small puzzle and reads without numbers.
- Source: `b2c39191:docs/world/GDD/RPG_SYSTEMS_DESIGN.md`
- Status then: document only
- Home today: parked; costly with handheld buttons.
- Tone check: fine for all ages

### Mystery finds, named at rest
- Area: economy
- Idea: Rare items arrive unidentified and reveal themselves at a rest stop or with a one-use reader. Treasure rooms and rest rooms matter more because of it.
- Why it is worth keeping: it adds a second reveal moment to one find.
- Source: `b2c39191:docs/world/GDD/DUNGEON_CRAWLER_DESIGN.md`
- Status then: partly built (an unidentified flag existed)
- Home today: a Scrapyard part with an unknown owner, revealed by a cataloguer; the memory mark is designed, a delayed reveal is studio-new.
- Tone check: fine for all ages

### Say what lasts
- Area: progression
- Idea: Each mode declares whether its hero is temporary, permanent or mixed: some lose everything but memory, some keep whatever happened, some lose the captain but keep the routes opened. The rule is written before the mode is built.
- Why it is worth keeping: it settles save design and player expectations early.
- Source: `3d4a3fc3:docs/reference/THE_LIVING_WORLD.md`
- Status then: document only
- Home today: Scrapyard already separates run save and lasting record; use as a one-line header in each game design.
- Tone check: needs rewording (no permadeath framing)

### Gifts between games, never gates
- Area: progression
- Idea: One player record spans several games. Progress in one grants a small themed perk in another, such as seeing risky routes early or reading a rival's mood. Nothing is ever locked behind another game, and sharing is read-only bonuses.
- Why it is worth keeping: it rewards loyalty without punishing newcomers.
- Source: `3d4a3fc3:docs/reference/THE_LIVING_WORLD.md` ; `2af3196b:docs/reference/LIVING_WORLD.md`
- Status then: document only (the shared state file never existed)
- Home today: studio-wide, later, on shared saves; parked.
- Tone check: fine for all ages

### Wall of earlier heroes
- Area: progression
- Idea: Each run's hero gets a generated name, and when the run ends their role, depth reached and notable deeds are written on a wall at home. The stated cost is tiny and the emotional return large.
- Why it is worth keeping: failed runs leave something visible.
- Source: `b2c39191:docs/world/GDD/RPG_SYSTEMS_DESIGN.md`
- Status then: partly built (not carried in the shared save)
- Home today: a Scrapyard playbill of past performances in the Gallery; studio-new.
- Tone check: needs rewording (record the show, not a death)

### Farewells with weight
- Area: events
- Idea: When a pilot was lost in the old space game, a rule decided the odds, wrote an epitaph from the cause, kept the record in a memorial and offered a limited way back. Only a few slots existed, so each pilot counted.
- Why it is worth keeping: the lesson is that a goodbye needs a record and a reason, even in gentler form.
- Source: `f5804247:ARCHITECTURAL_SINGULARITY.md`
- Status then: partly built, then deleted
- Home today: the Scrapyard story design already has a gentler version (a story loss, a place that stays, an optional return).
- Tone check: not for a children's game (as written)

## Interface and audio-visual

### Faces from a few numbers
- Area: audio-visual
- Idea: Eight moods come from eye openness and shape, brow angle, mouth curve, blush and one small symbol, with temperament setting how strongly each shows. A close-up mode enlarges the same face for talks, and a silhouette mode with a coloured glow hides identity while keeping the shape readable.
- Why it is worth keeping: expressive characters without drawing a sheet for each mood.
- Source: `6f1cdf5e:docs/world/GDD/VISUAL_EXPRESSION_SPECIFICATION.md`
- Status then: partly built (tier effects; expressions not found)
- Home today: Scrapyard portraits and the shadow-to-filled Gallery bodies; silhouettes designed, a mood table is studio-new.
- Tone check: fine for all ages

### The device wears the damage
- Area: audio-visual
- Idea: The on-screen instrument changes colour, flicker and scan lines as power runs down, typing story text more shakily when low. Heat and damage add their own distortion.
- Why it is worth keeping: state is felt without a gauge.
- Source: `92ca5d8d:archive/legacy_docs_2026/SYSTEM_MANUAL.md` ; `f5804247:ARCHITECTURAL_SINGULARITY.md`
- Status then: partly built
- Home today: the old controller that flickers in Scrapyard act 2; the flicker is designed, tying its text style to its state is a natural step.
- Tone check: fine for all ages (respect the flash limit and offer off)

### Motion before art
- Area: audio-visual
- Idea: A race felt thrilling as soon as the camera followed the pack, before the art was done. The written polish order is camera first, ground second, characters third.
- Why it is worth keeping: it tells a solo developer where polish pays first.
- Source: `6f1cdf5e:docs/world/GDD/VISION.md`
- Status then: built
- Home today: Scrapyard combat-feel releases already order timer, hits, effects, bodies.
- Tone check: fine for all ages

### A home that visibly grows
- Area: world
- Idea: Home starts as wreckage and turns beautiful: one room becomes a nursery, clinic, training hall, vault or market, and arrivals wander in it. It must never be a menu screen.
- Why it is worth keeping: progress is something you walk around in.
- Source: `6f1cdf5e:docs/reference/WORLD_BIBLE.md`
- Status then: partly built (garden zones drawn; expansion document only)
- Home today: the Scrapyard design already has the Yard filling as characters are freed.
- Tone check: fine for all ages

### Rooms with slots and rules
- Area: interface
- Idea: Home areas are typed slots with a capacity, who may stay (by life stage) and a purpose, enforced by the container. A nursery speeds growth; other zones do other jobs.
- Why it is worth keeping: placement becomes a clear decision and an easy test.
- Source: `9c39dfd2:docs/engine/SDD/ECS_EXTENSIONS.md`
- Status then: document only
- Home today: parked; possible for Yard stations.
- Tone check: fine for all ages

### Say what trains it
- Area: interface
- Idea: Each stat bar carries a short line naming the activity that raises it, and each activity says in plain words what it builds. The player never has to work out the link.
- Why it is worth keeping: removes guessing at no cost.
- Source: `6f1cdf5e:docs/engine/SDD/STAT_SYSTEM.md`
- Status then: document only
- Home today: Scrapyard workshop hints; studio-new as a rule.
- Tone check: fine for all ages

## Engine

### One door for new creatures
- Area: engine
- Idea: Every creature is built through one template that checks required fields, names and identifiers and refuses bad ones. Loading old saves only warns, so nobody loses a companion.
- Why it is worth keeping: strict on creation, forgiving on load.
- Source: `9c39dfd2:docs/engine/SDD/ECS_EXTENSIONS.md`
- Status then: partly built
- Home today: part and character loading in the studio; it already validates data and migrates saves.
- Tone check: fine for all ages

### Computed stats only
- Area: engine
- Idea: Screens never read raw genes or base values. One layer combines base, stage, training, heritage and gear, with fixed limits, and awards return a result without changing anything themselves.
- Why it is worth keeping: one place to test and tune.
- Source: `6f1cdf5e:docs/engine/SDD/STAT_SYSTEM.md`
- Status then: partly built (most computed at the lowest stage by mistake)
- Home today: studio combat already computes from parts; keep the rule.
- Tone check: fine for all ages

### Changes as named records
- Area: engine
- Idea: Each world change is a small serialisable record that says what happened and what it touched, kept in a bounded log. A related design saves only changes on top of a seeded base, versioned and applied in order.
- Why it is worth keeping: replay, bug reports and recovery come almost free.
- Source: `9c39dfd2:docs/engine/SDD/ECS_EXTENSIONS.md` ; `e49f405d:docs/engine/SDD/DELTA_PERSISTENCE.md`
- Status then: document only
- Home today: the studio already plans replay from seed and record; a change log is studio-new.
- Tone check: fine for all ages

### One logical screen everywhere
- Area: engine
- Idea: Every renderer draws one fixed small picture, and each device only scales it. Game logic then behaves the same on a weak handheld and a desktop.
- Why it is worth keeping: the weakest target sets honest limits.
- Source: `924a8fa0:.windsurfrules`
- Status then: partly built (several renderers ignored it)
- Home today: studio already has a shared core with many hosts.
- Tone check: fine for all ages

### Truth in one place, views plug in
- Area: engine
- Idea: The simulation publishes plain snapshots and any number of views read them, locally or over a network. A crashed view leaves the game state intact.
- Why it is worth keeping: it allows a spectator screen, a headless test or a new host.
- Source: `8009dedb:README_ADR_123_LOCAL_FIRST.md`
- Status then: partly built, then deleted
- Home today: studio hosts already load and call one core.
- Tone check: fine for all ages

## Testing and workflow

### Check the world before play
- Area: testing
- Idea: A validator walks all content before release. It reports broken exits, unreachable places, goals nobody can meet and unknown words.
- Why it is worth keeping: it catches the turn-twenty crash at build time.
- Source: `6a728a91:DEVTOOLS_GUIDE.md`
- Status then: failed (the content format changed and the checker was not updated)
- Home today: Scrapyard map, lore and dialogue tests; line-length and coverage tests are designed.
- Tone check: fine for all ages

### An author's dashboard
- Area: interface
- Idea: One screen for writers shows quest progress, each character's card and standing, a log of story events and a grid of who feels what about whom. A click-to-paint map tool sits beside it.
- Why it is worth keeping: long multi-run stories are hard to debug without seeing state.
- Source: `48e05e02:src/dgt_engine/tools/README.md`
- Status then: failed (dashboard expected fields the models lacked)
- Home today: a story-state viewer for Scrapyard beats and Lost Things; studio-new.
- Tone check: fine for all ages

### Play leaves a manifest
- Area: testing
- Idea: Every session writes the path taken, standing changes, the seed and timing figures. A saved reference run can then be compared with a new one.
- Why it is worth keeping: a play report becomes reproducible.
- Source: `1988494e:README_DGT.md` ; `7f86d574:USER_MANUAL_DIRECTOR_HUD.md`
- Status then: partly built (reference runs used the clock as seed)
- Home today: Scrapyard is designed to replay its cast from seed and record; a written manifest is studio-new.
- Tone check: fine for all ages

### The floor only rises
- Area: testing
- Idea: No failing tests, the passing count never drops, every skip states its reason and when it will be fixed, and each new system names its minimum tests before coding. A related plan runs a few critical tests first and wider tiers later.
- Why it is worth keeping: simple rules, but only if a tool computes the number.
- Source: `271a2dc1:docs/engine/TDD/TEST_FLOOR_RULES.md` ; `58d5aa31:docs/engine/SDD/TEST_SUITE_OPTIMIZATION.md`
- Status then: failed (many different counts; the final snapshot had failures)
- Home today: studio already has affected-test selection and gates.
- Tone check: fine for all ages

### Say how binding a page is
- Area: workflow
- Idea: Design pages say "strong guidance", engine contracts say "hard", test rules say "never break", and each header names where the text came from. A reader knows the weight of a page before reading it.
- Why it is worth keeping: readers and agents know what they may bend.
- Source: `6f1cdf5e:docs/world/GDD/SYSTEMS_MAP_DESIGN.md` ; `b2c39191:docs/engine/SDD/SYSTEMS_MAP_CONTRACTS.md`
- Status then: built (adopted only in the last days of design work)
- Home today: studio design headers already say what wins on conflict; a binding level is a small addition.
- Tone check: fine for all ages

### Close open questions in the spec
- Area: workflow
- Idea: A spec ends with numbered open questions, each answered in place, then marked locked before work starts. Required tests are listed by name in the same file.
- Why it is worth keeping: decisions are found where they apply.
- Source: `6f1cdf5e:docs/engine/SDD/STAT_SYSTEM.md`
- Status then: built
- Home today: studio directives and decision records; adopt as a template section.
- Tone check: fine for all ages

### Straight, sidestep, reframe
- Area: workflow
- Idea: A plan always offers the direct route, a sidestep that tackles the biggest risk, and a smaller or different question. Open questions are listed before any code is written.
- Why it is worth keeping: it stops the first idea being the only one considered.
- Source: `b2c39191:docs/agents/ARCHIVE/prompts/strategist_system.md`
- Status then: built (partly offline fallbacks)
- Home today: planning step in the agent harness, for large choices only.
- Tone check: fine for all ages

### Cheapest layer that can answer
- Area: workflow
- Idea: A command first reads files, then computes locally, then asks a local model, and only then a paid one, falling back down if a layer is missing. It prints which layers it used.
- Why it is worth keeping: cost stays visible and low.
- Source: `4b9cd666:docs/ADJ_SYSTEM_LAYERS.md`
- Status then: partly built (paid layer left as future work)
- Home today: agent harness routing.
- Tone check: fine for all ages

### Prompts that small models obey
- Area: workflow
- Idea: Put the output format first, give one filled example marked "do not copy", never use bracket placeholders, require a file path in each task, and show a bad answer explaining that claims without evidence are rejected. Each prompt change was logged with the weakness it fixed.
- Why it is worth keeping: these came from observed failures and still apply to cheap models.
- Source: `b2c39191:docs/agents/ARCHIVE/prompts/quality_log.md` ; `b2c39191:docs/agents/ARCHIVE/prompts/archivist_fewshot.md`
- Status then: built (invented file paths still got through)
- Home today: studio local-model prompts and harness briefs.
- Tone check: fine for all ages

### Toy first, engine second
- Area: workflow
- Idea: A mechanic is proved in one standalone file with no engine imports, labelled with what it teaches and where it will go. Only then is a short spec extracted from it.
- Why it is worth keeping: the late physics and dice specs were extracted straight from working toys.
- Source: `39b8a34b:demos/README.md` ; `df2ec1b2:docs/engine/SDD/DICE_VISUALIZER.md`
- Status then: built
- Home today: studio demo folders; add the "teaches / goes to" label.
- Tone check: fine for all ages

### Each demo gives something back
- Area: workflow
- Idea: No demo may leave the shared engine weaker; anything two demos need is moved into shared code before a second copy is written. Shared code holds nothing specific to one game.
- Why it is worth keeping: it names when to extract.
- Source: `3d4a3fc3:docs/core/RPGCORE_CONSTITUTION.md` ; `72ec3efc:docs/planning/GOALS.md`
- Status then: partly built (three engine layers still coexisted)
- Home today: studio shared-modules-by-default decision already says this.
- Tone check: fine for all ages

### Pay down one note per touch
- Area: workflow
- Idea: Any file you change must also resolve one old to-do mark. The remaining count is tracked so progress shows.
- Why it is worth keeping: small, steady cleanup without a cleanup project.
- Source: `92ca5d8d:archive/legacy_docs_2026/adr/ADR_191_DEBT_TO_ASSET_CONVERSION.md`
- Status then: document only (no evidence it was followed)
- Home today: parked; conflicts with keeping changes small.
- Tone check: fine for all ages

### Retire with a map
- Area: workflow
- Idea: Archived material carries a banner saying it is historical, and dead tests are excluded from runs. A final read-only analysis states measured numbers and says it replaces all earlier audits.
- Why it is worth keeping: a future reader knows what to trust.
- Source: `02aef64a:PHASE_0_REPO_ANALYSIS_2026-06-18.md` ; `f2d9e51c:archive/dead_tests_2026/README.md`
- Status then: built
- Home today: studio archive recovery index and isolation tests already exist.
- Tone check: fine for all ages

## The twelve to salvage first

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

## Lessons from failures, as rules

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

## Coverage and what remains unread

By extension, 1,681 paths with prose-type extensions were ever tracked, with virtual environments filtered out but
some Rust build metadata included: 745
Markdown, 520 `.yaml` and 3 `.yml`, 313 JSON, 97 text, 3 TOML. Only the latest version of each path was read unless
stated. In the text dumps used for reading, code blocks longer than 14 lines were cut to their first and last lines, so
long code samples inside documents were mostly not read.

**Read through** (apart from those cut blocks): world and engine design pages (world notes, vision, narrative arc,
world bible, colony in both versions, systems map and its specification, origin specification, both living-world pages,
both dungeon designs, RPG systems, demos, genetics, lifecycle, personality, visual expression, culture combat, design
pillars, goals, engine constitution, all short engine contracts, stat system, architecture bridge, test floor rules);
story bible and the three story pages; design notes, both agent memory files, project journals, shared-layer
constitution, early plan, spec and session directives; the scene and UI inventory, template guide, session protocol,
tech debt, phase 3 pages; the theatre and director pages; master seed (long tables cut); the first architecture
overview, developer tooling guide (most), early roadmap, milestones, vision, decision tree, system manual; the final
repository analysis; nine agent prompt files and the quality log.

**Read in part:** extension contracts; decision records 058, 191, 202 and 203; headless training, pilot roster,
singularity, local-first and drift pages; session start ritual, handheld optimisation, tycoon audit (opening);
governance CLI pages; one lore validation report in full and risk sections of four others; planning task titles; agent
rule file (first 150 lines); several early platform readmes; dialogue data structure; samples of narratives, technique
library, trade map, enemy, scene, demo manifest, locker, object, material, template and prefab data; tournament data
(one file); root readme versions (headings).

**Sampled or counted only:** session logs (all archivist files searched for the test stub; a handful of other kinds
read in part); harvested sprite metadata (about 460 generated YAML files, one sampled); keyword sweep over about 630
prose files, which does not count as reading.

**Unread** (name or heading only, or not opened):
- Root and `docs/` status reports: governance audits and hand-offs, engine analysis, inventories, indexing,
  documentation, demo, sprite, strategy and integration audits, rendering context, engine, rendering and asset audits,
  early goals, milestones and tasks pages, session and delivery summaries, version, state, manifest and release pages.
- Decision records 056, 062, 075, 192, 193, 200, 201, 204, their index and developer guide.
- Long first architecture file beyond headings; rendering summaries and display specification; body, rust, solid,
  display and refactoring guides; launch and build pages.
- Godot and C# documents; Phase D and E documents; test suite plan beyond headings.
- The genetics validation report beyond its opening.
- Swarm guides, ecosystem analysis, remaining agent prompts, agent configuration YAML, symbol cache.
- Build logs, test output text, telemetry, saved games, sweeper and benchmark JSON, font atlases, vector metadata,
  brain files, most scenario and demo-run JSON, the older gameplay theme file.
- Earlier revisions of documents that changed over time, except a vision comparison. Archive copies were assumed to
  match their originals apart from a banner and were not compared.
- Commit messages (only searched by keyword). Local settings and environment files were deliberately not opened.
- Studio side: only the Scrapyard design headings and some of their text, design-keyword searches, one creature
  system page and folder names. "Studio-new" claims are correspondingly weak.
