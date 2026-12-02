# rpgCore: concepts salvaged from code, tests and scripts

Fourth pass over the retired project rpgCore, dated 2026-11-30. It covers code that the history, rendering, world
generation and systems reports did not read, or mentioned only in passing. Everything comes from reading source;
nothing was run. "Built" means the code reads as a working path, not that it was seen working. Several headline
loops in this project look finished and are not, so check each status line.

Source form is `sha:path` for `git show` in the rpgCore history. `829c0989` is the final commit. "Home today" names the
Scrapyard design area or a kind of studio game; "not found" means not found in the design headings and rules searched.

## World, events and progression

### Treeline Watchers
- Area: world
- Idea: A shy settlement does not join on request. It watches in silence, then acknowledges you after one visit, then after three visits is "considering you" and can be invited. Each visit costs one of the day's actions and adds 5 trust to every member; a gift of 2 resources adds 10; the one who trusts you most is the one who comes.
- Why it is worth keeping: The player can read a stranger warming up in three short lines, with no meter needed.
- Source: 829c0989:src/apps/slime_clan/scenes/overworld_scene.py ; 829c0989:src/apps/slime_clan/ui/overworld_ui.py
- Status then: partly built (the text says "return tomorrow" but the invite appears at once)
- Home today: Chimera Scrapyard events on the web map; character beats already include a trust step, but no visible warming-up stages were found.
- Tone check: fine for all ages

### Gone Quiet
- Area: events
- Idea: When every neighbouring place is occupied by either side, a shy settlement goes into hiding instead of being conquered. While hidden it accepts only a gift. It comes back when you free a place next to it (trust +5), and after more than 10 days alone its trust slowly falls (-2 a day).
- Why it is worth keeping: Pressure closes a door without destroying anything, and the player knows how to reopen it.
- Source: 829c0989:src/apps/slime_clan/scenes/overworld_scene.py
- Status then: partly built (your own neighbouring places also trigger hiding)
- Home today: Chimera Scrapyard hidden places or rotating cast; not found.
- Tone check: fine for all ages

### Almost Said Yes
- Area: characters
- Idea: Above 60 trust, each day a character rolls a 20-sided die to join, against a target of 25 minus a fifth of their trust (never below 5). A failed roll adds 2 trust, so every near miss makes the next day likelier.
- Why it is worth keeping: Chance gives suspense while the built-in rise means bad luck can never stall a child forever.
- Source: 829c0989:src/apps/slime_clan/colony.py ; 829c0989:tests/unit/slime_clan_colony_test.py
- Status then: built
- Home today: Scrapyard character recruitment or any shared "trust" rule; not found.
- Tone check: needs rewording (it was framed as changing sides)

### Morning Arrival
- Area: events
- Idea: Someone joining is its own short moment between days: a card says they left their old home overnight and were waiting at your fire by morning. Several arrivals play one after another, each for two seconds.
- Why it is worth keeping: A roster change becomes a story beat for the cost of two lines.
- Source: 829c0989:src/apps/slime_clan/ui/overworld_ui.py ; 829c0989:src/apps/slime_clan/scenes/overworld_scene.py
- Status then: built
- Home today: The Scrapyard home yard, where freed characters gather; an arrival card was not found.
- Tone check: needs rewording ("slips away in the darkness")

### Two Ways Home
- Area: progression
- Idea: A campaign can be won by holding enough places (4) or by collecting enough pieces of your broken craft (5) and leaving. Each salvage site pays 2 pieces once only, so leaving means exploring several sites rather than farming one.
- Why it is worth keeping: It lets a player who dislikes conquering finish by collecting.
- Source: 829c0989:src/apps/slime_clan/scenes/overworld_scene.py
- Status then: failed (the only salvage site is your own home, which cannot be attacked unless a rival takes it first, and pays at most 2 of the 5 needed; the test sets the count to 5 by hand)
- Home today: Scrapyard approved endings, or a "gather the pieces" side goal; no collect-to-leave counter found.
- Tone check: needs rewording (the old closing line was about not looking back)

### Three Moves a Day
- Area: progression
- Idea: The player gets 3 actions a day and presses an end-day button. Only then does the world move: rivals expand, held resource places pay out, neglected friendships fade and arrivals happen.
- Why it is worth keeping: It makes a natural stopping point on a handheld and a clear cause for every change.
- Source: 829c0989:src/apps/slime_clan/scenes/overworld_scene.py ; 829c0989:tests/unit/slime_clan_day_action_test.py
- Status then: built (one choice, "observe", spends an action and shows nothing)
- Home today: Scrapyard map walking between runs; not found.
- Tone check: fine for all ages

### Slip Past or Stand
- Area: combat
- Idea: A skirmish is a 10 by 10 field with blocked tiles. You win either by reaching the far corner or by meeting the chaser and beating it; standing next to it starts the fight. The chaser always steps straight toward you, so a clever player can leave it stuck behind rubble.
- Why it is worth keeping: One tiny rule set offers a puzzle way and a fighting way through the same gap.
- Source: 829c0989:src/apps/slime_clan/battle_field.py ; 829c0989:tests/unit/battle_field_test.py
- Status then: partly built (field and chase work; the hand-off to the fight differs between two versions)
- Home today: A Scrapyard hazard event ("pass, or take the longer way"); a movement puzzle was not found.
- Tone check: needs rewording ("squad wiped")

### Pause at the Find
- Area: events
- Idea: When the walking explorer reaches a point of interest, it stops in a visible "thinking" state, the discovery text arrives, and it moves on after a time limit even if nothing arrives. Pending finds are handled before new wandering.
- Why it is worth keeping: A deliberate beat tells the player this spot mattered and can never hang the game.
- Source: 61753d87:src/actors/voyager.py
- Status then: partly built (the text was meant to come from a language model)
- Home today: Between-fight events with pre-written lines; events exist as a design.
- Tone check: fine for all ages

### Place Sense Sheet
- Area: world
- Idea: Every place carries a small fixed sheet: mood, lighting, smells, sounds, a few notable objects and one hint about its state. If no special line exists, a plain description is assembled from the sheet, so no place is ever blank.
- Why it is worth keeping: It gives writers and artists one checklist per place and gives sound and art the same facts as text.
- Source: 829c0989:src/dgt_engine/logic/scenic_anchor.py
- Status then: partly built (a few places filled in by hand)
- Home today: Scrapyard areas and fight stages, soft text beside each place; not found.
- Tone check: fine for all ages

### Rug Ladder and One Rope
- Area: world
- Idea: Home is a worn bedroom with a storage chest, a ladder hidden under a rug that leads down, and one escape rope beside it. The rope is a single ticket home that must be bought again; backing out of a run still reports how many encounters you cleared.
- Why it is worth keeping: A cosy, surprising front door to adventure, with a safety line a child understands at once.
- Source: 829c0989:src/apps/dungeon_crawler/hub/the_room.py ; 829c0989:src/apps/slime_breeder/scenes/scene_dungeon_path.py
- Status then: partly built (chest and rope are rules; the rope's use in the final screens was not traced)
- Home today: A Scrapyard hidden place or a one-use "go home" item; not found.
- Tone check: fine for all ages

## Story and characters

### Words Open Replies
- Area: story
- Idea: Hearing certain lines teaches the player a word. Later conversations offer extra replies only to someone who has learned that word, alongside ordinary yes or no conditions.
- Why it is worth keeping: Buried lore becomes useful, because what you read changes what you can say.
- Source: 829c0989:src/shared/narrative/conversation_graph.py ; 829c0989:src/shared/narrative/keyword_registry.py
- Status then: partly built (the rules work in code; no shipped dialogue file I searched used them)
- Home today: Scrapyard lore pieces feeding the dialogue chooser; not found.
- Tone check: fine for all ages

### The Fifth Reply
- Area: story
- Idea: Each prompt offers five replies. Usually they keep you in your current mood path, but the odd one can cross into another path, even on the last exchange, and change which of five endings you get.
- Why it is worth keeping: A small, repeatable shape gives surprise without a sprawling story tree.
- Source: 829c0989:assets/demos/last_appointment/appointment.json ; 829c0989:tests/test_last_appointment.py
- Status then: built (data complete; the earlier systems report found the screen's input handling broken)
- Home today: Scrapyard character talks; not found.
- Tone check: fine for all ages as a structure (the old story's theme is not for a children's game)

### One Deed, Five Tellers
- Area: story
- Idea: The same facts about a hero are retold in different voices: a formal report, a tall tale, a mechanic's technical note, a private diary entry and a debrief. Only the voice changes.
- Why it is worth keeping: A few templates per voice make one event feel noticed by a whole community.
- Source: baaae0c3:src/dgt_core/utils/llm_prompt_generator.py
- Status then: partly built (prompt templates for a language model; no offline text)
- Home today: Scrapyard rumours and gallery notes, written ahead by hand; not found.
- Tone check: needs rewording (military voices)

### The Quiet Sweeper
- Area: characters
- Idea: The least noticed person in a busy square, someone sweeping beside the fountain, is the one who knows the secret, and shares it only when asked kindly. Neighbours carry their own plain facts such as a debt, a grudge or high prices.
- Why it is worth keeping: It rewards a child for talking to the person everyone walks past.
- Source: 829c0989:src/dgt_engine/game_engine/scenarios.py
- Status then: partly built (the data exists; no completed reveal was traced)
- Home today: A Scrapyard character or rumour source; not found.
- Tone check: fine for all ages

## Creatures, breeding and progression

### Names for the Mix
- Area: creatures and breeding
- Idea: A creature's build earns a title from the lineages in it, counting any share of 5% or more: one lineage; two that are neighbours on a six-point wheel; two opposites; two one step apart; then three, four, five and all six, each with its own name. Rare pairings of title and age get a further special title.
- Why it is worth keeping: Mixing becomes a collection goal with names, not just numbers (an earlier report mentions the tiers only in passing).
- Source: 829c0989:src/shared/genetics/genome.py
- Status then: partly built (the wheel table in code disagrees with the design, per the systems report)
- Home today: Scrapyard brand mixes: titles for builds; brand sets give bonuses, mix titles not found.
- Tone check: needs rewording (some tier names)

### Body Picks the Gait
- Area: creatures and breeding
- Idea: Shape decides how a creature races. Very round and large ones roll: never jumping, slow to start, building up to 1.4 times speed, fast on grass and poor in mud. Small, calm ones skim: quick over water, bad on rock. The rest hop, and a jump softens any ground penalty.
- Why it is worth keeping: Looks and parts visibly change how a creature moves, which a child can predict.
- Source: 829c0989:src/shared/racing/movement_type.py ; 829c0989:src/shared/racing/movement_profiles.py
- Status then: failed for rollers (real creatures never store roundness, so none are classed as rollers; the test attaches the value by hand)
- Home today: Leg parts in Scrapyard, or the racing game; legs have a speed number, no movement styles found.
- Tone check: fine for all ages

### Home Ground Helps
- Area: creatures and breeding
- Idea: Some lineages have one favourite ground (cold-land on water, fire on rock, marsh on mud). On it, the speed penalty is halved but never turns into a bonus above normal.
- Why it is worth keeping: A one-line rule makes the choice of who to send matter without making anyone unbeatable.
- Source: 829c0989:src/shared/racing/race_track.py
- Status then: built (the systems and world reports note other faults in the race demo)
- Home today: Scrapyard fight stages (currently scenery) or the racing game; not found.
- Tone check: fine for all ages

### Resting Champions
- Area: creatures and breeding
- Idea: A retired racer leaves competition but is not removed. It keeps its own greyed view in the roster and can still be chosen as a parent.
- Why it is worth keeping: A child never has to lose a favourite to make room for progress.
- Source: 829c0989:src/dgt_engine/game_engine/breeding_logic.py ; 829c0989:src/apps/tycoon/ui/views/roster_view.py
- Status then: partly built (logic copied from an earlier game; the app around it has broken imports)
- Home today: Scrapyard retired bodies or frames in the gallery; not found.
- Tone check: fine for all ages

### How We Met
- Area: creatures and breeding
- Idea: Every companion keeps a card of how it joined: which day, what it cost, how long it has been with you, and its races, wins and earnings since.
- Why it is worth keeping: A few stored facts turn a collection entry into a shared history.
- Source: 829c0989:src/apps/tycoon/systems/stable_manager.py
- Status then: partly built (the way it joined is passed in but never stored; the app's imports are broken, per the earlier survey)
- Home today: Scrapyard gallery: where each part or bot was first got; the gallery lists who was met, no such card found.
- Tone check: fine for all ages

### First Finder
- Area: progression
- Idea: A discovery book records each new pattern once, with when it was found, in which wave and generation, from what kind of source, and which earlier finds it grew from, viewable as a family tree. Finding it again changes nothing.
- Why it is worth keeping: It gives every gallery entry an origin story.
- Source: 829c0989:src/dgt_engine/game_engine/logic/knowledge_library.py
- Status then: partly built (no live caller traced)
- Home today: Scrapyard lasting record, which already only grows; discovery credit not found.
- Tone check: fine for all ages

### Family Tree Trim
- Area: engine
- Idea: Each creature gets a fingerprint computed from its genes, so the same one cannot be logged twice. When the history grows too long, old generations are removed but their champions are kept, and tracing ancestors stops after ten steps.
- Why it is worth keeping: Saves stay small on a handheld without forgetting the heroes.
- Source: 48c6c0ce:src/dgt_core/registry/evolution_log.py
- Status then: built (deleted the next day in a rewrite)
- Home today: Shared save engine rules for any breeding or build history; not found.
- Tone check: fine for all ages

### Earned Nicknames
- Area: progression
- Idea: A pilot's title follows how it actually plays: accuracy above 80% makes it the marksman, a habit of unusual moves makes it the explorer, a high overall score makes it the chaser, and anything else the all-rounder.
- Why it is worth keeping: The game notices the player's own style and says so.
- Source: 320a9560:src/dgt_core/simulation/pilot_registry.py
- Status then: built (deleted in the 02-08 rewrite)
- Home today: Scrapyard end-of-run card or gallery; not found.
- Tone check: needs rewording (military titles)

### Loser Learns Too
- Area: progression
- Idea: In a friendly bout the winner earns 50 experience and the loser 20.
- Why it is worth keeping: Losing still moves a child forward.
- Source: 829c0989:src/apps/slime_breeder/scenes/scene_sumo.py
- Status then: built
- Home today: Scrapyard keeps Scrap and parts after a loss by design; a consolation reward per fight was not found.
- Tone check: fine for all ages

## Combat and economy

### Last One Standing
- Area: combat
- Idea: A guard changes behaviour when no friends are left: it stops protecting and makes clumsy desperate swings (roll twice, keep the worse) at the weakest rival. Other roles also pick moves from the state of their team.
- Why it is worth keeping: An automatic fighter that reacts to its situation reads as having feelings.
- Source: 829c0989:src/apps/slime_clan/auto_battle.py ; 829c0989:tests/unit/slime_clan_autobattle_test.py
- Status then: built (static reading)
- Home today: Scrapyard rival move choice, which currently weighs expected damage; situational quirks not found.
- Tone check: needs rewording ("desperate bash", "dead")

### Helper of the Match
- Area: combat
- Idea: After a team fight one member is named the standout from a score made of 40% damage, 20% accuracy, 20% survival and 20% knockouts plus assists. Over many fights the game can say who is reliably the star.
- Why it is worth keeping: It ends a fight on praise for someone; adding healing and blocking to the score would let support roles win it.
- Source: 829c0989:src/dgt_engine/systems/kernel/post_battle_reporter.py
- Status then: partly built (no caller of the report found)
- Home today: Scrapyard after-fight screen naming the best part; not found.
- Tone check: needs rewording

### Restraint Badges
- Area: progression
- Idea: Besides count milestones, badges reward style: nothing got through in at least 5 cleared waves; 10 waves cleared with a single tower; or, the opposite, 10 or more towers placed and 20 waves cleared.
- Why it is worth keeping: Style badges invite replaying the same content a new way.
- Source: 829c0989:src/shared/ecs/utils/tower_defense_feedback.py
- Status then: failed (the tower game it scores cannot be played, per the systems report)
- Home today: Scrapyard secret unlock conditions as data, or the tower game; set-based triggers exist in design, restraint badges not found.
- Tone check: fine for all ages (rename the grand titles)

### Heavy Drinks More
- Area: economy
- Idea: Power spent per second equals effort times a base rate times weight divided by ten, never less than the base. Heavy builds are sturdy but run dry sooner.
- Why it is worth keeping: One formula gives armour a cost a player can feel.
- Source: 829c0989:src/dgt_engine/game_engine/survival_game.py ; 829c0989:src/apps/space/space_physics.py
- Status then: built
- Home today: Scrapyard heavy parts against move uses or power; not found.
- Tone check: fine for all ages

### Sit-Down Meter
- Area: combat
- Idea: Racers spend energy at a rate set by the ground. An exhausted racer (5 left) sits and rests; it was meant to rise again at 50, with call-outs for low energy at 20 and 10, recovery, checkpoints and a change of leader.
- Why it is worth keeping: A visible nap creates comebacks and gives a commentator something to say.
- Source: 829c0989:src/dgt_engine/systems/race/race_arbiter.py ; 829c0989:src/dgt_engine/systems/race/physics_engine.py
- Status then: failed (movement resumes as soon as energy reaches 5 while the referee waits for 50)
- Home today: The racing game; not compared.
- Tone check: fine for all ages

### Soft Second Chance
- Area: combat
- Idea: A slow bump only damages and bounces you; only a fast crash ends the run. After a knock-out the pilot blacks out briefly, returns in a safe spot and is see-through and untouchable for a moment.
- Why it is worth keeping: Mistakes stay readable and survivable for young players.
- Source: 829c0989:src/dgt_engine/game_engine/survival_game.py ; 829c0989:src/dgt_engine/game_engine/actors/asteroid_pilot.py
- Status then: partly built (two separate prototypes)
- Home today: Any studio action game; not compared.
- Tone check: fine for all ages

## Interface and audio-visual

### Odds Before the Tap
- Area: interface
- Idea: Show what a choice may do before the player commits: pointing at a rival tile shows the chance of winning it, and pairing two creatures shows the range each stat may fall in (about 5% either side). A trading demo likewise put a risk word on each travel button.
- Why it is worth keeping: It turns luck into a decision and prevents "that was unfair".
- Source: 829c0989:src/apps/slime_breeder/scenes/breeding_scene.py ; 829c0989:src/apps/slime_clan/territorial_grid.py
- Status then: partly built (separate screens, no shared rule)
- Home today: Scrapyard already shows hit chance per target in fights; extend to events, trades and roads.
- Tone check: fine for all ages

### Rival Blinks First
- Area: interface
- Idea: Before any move takes effect, the chosen tile blinks three times at 300 milliseconds a step, for the rival and for you alike, and input waits.
- Why it is worth keeping: A child always sees what the opponent did and why the board changed.
- Source: 829c0989:src/apps/slime_clan/territorial_grid.py
- Status then: built
- Home today: Scrapyard fight telegraphing on the handheld; attack animation is planned, a pre-move marker not found.
- Tone check: fine for all ages

### Visible Caution Ring
- Area: interface
- Idea: A robot pilot draws its own safety circle on screen. Each near miss it remembers widens the circle by 2, from 25 up to 50, so you can watch it become more careful.
- Why it is worth keeping: It shows learning without a single number or word.
- Source: 829c0989:src/apps/space/sentient_scavenger.py
- Status then: partly built (the earlier survey found this app's imports broken)
- Home today: A Scrapyard companion or rival habit made visible; parked.
- Tone check: fine for all ages

### Living Title Yard
- Area: interface
- Idea: The title screen is inhabited. Each resident moves by temperament: a hot one darts and turns every 1.5 seconds, a quick breeze type races, a slow marsh type ambles, a huge cold one stops for 4 to 8 seconds, a sociable one drifts to its nearest neighbour and sways there, each bobbing at its own rhythm.
- Why it is worth keeping: The cast's personalities show before the player presses anything.
- Source: 829c0989:src/shared/ui/scenes/scene_main_menu.py ; 829c0989:tests/unit/ui/test_main_menu_scene.py
- Status then: built (the slow walker can jitter because its direction is re-rolled every frame)
- Home today: Scrapyard front menu already places random bots in the yard; movement habits not found.
- Tone check: fine for all ages

### Brightening Home
- Area: audio-visual
- Idea: The home garden is drawn at 60% brightness and gains 15% per level up to full, so progress literally lights the place up.
- Why it is worth keeping: A reward the player sees every time they come back, for the price of one number.
- Source: 829c0989:src/shared/rendering/garden_renderer.py
- Status then: partly built (the level is always set to 0)
- Home today: The Scrapyard home yard, designed to fill as friends are freed; light and colour could follow.
- Tone check: fine for all ages

### Name Your Colours
- Area: audio-visual
- Idea: A player types any team name. A known theme name gives its palette, a partial match does too, and any other word is turned into a fixed hue, with a darker trim of the same hue, so the same name always looks the same.
- Why it is worth keeping: Personal colours with no colour picker and no wrong answer.
- Source: 829c0989:demos/slime_soccer.py
- Status then: built (standalone demo; do not copy its preset list without checking the names)
- Home today: Scrapyard colour skins or a player's team in any studio game; not found.
- Tone check: fine for all ages

### No-Spoiler Reel
- Area: audio-visual
- Idea: While a roll is animating, the faces flashed before it lands are never equal to the final result.
- Why it is worth keeping: The reveal always feels like a reveal.
- Source: 829c0989:src/shared/ui/dice_visualizer.py ; 829c0989:tests/unit/test_dice_visualizer.py
- Status then: built
- Home today: Any Scrapyard prize, chance event or part reveal; not found.
- Tone check: fine for all ages

### Journey Diary
- Area: progression
- Idea: A session writes one record of the route walked, distance covered, notable events, changes in how groups feel about you and places discovered, with a checksum and a readable summary.
- Why it is worth keeping: It can become an end-of-run map trail and a keepsake page.
- Source: 415a1917:src/utils/manifest_generator.py
- Status then: built (deleted in a later rewrite)
- Home today: Scrapyard end of run on the web map, then the gallery; route replay not found.
- Tone check: fine for all ages

## Testing and workflow

### Road Variety Gate
- Area: testing
- Idea: Flag a generated course if its ground-variety score is under 0.5 or more than 60% of it is plain ground.
- Why it is worth keeping: A two-number check catches dull seeds that are technically valid.
- Source: 8c80fbb4:src/dgt_core/simulation/terrain_mapper.py
- Status then: built as advice only (nothing is rejected; deleted in the 02-08 rewrite)
- Home today: Studio map and road validator, applied to event kinds along a road; not found.
- Tone check: fine for all ages

### Reward the New Move
- Area: testing
- Idea: Score an automatic player higher for behaviour that is rare, giving novelty half the weight. Pair opponents at random for the first 5 generations, by rating with some chance until 15, then strictly by rating.
- Why it is worth keeping: A playtest bot that seeks unusual actions reaches screens a greedy bot never does.
- Source: 843d0d37:src/dgt_core/simulation/training_paddock.py ; 4738473c:src/dgt_core/simulation/neuro_pilot.py
- Status then: partly built (the systems report found weak training results)
- Home today: A "novelty" policy in the studio playtest bot; not found.
- Tone check: fine for all ages

### Proof the Move
- Area: testing
- Idea: After moving code, a test asserts both that the new location imports and that the old files no longer exist.
- Why it is worth keeping: It stops a second, drifting copy, which was this project's most common decay.
- Source: 829c0989:archive/dead_tests_2026/test_kinetic_alignment.py
- Status then: built (later archived)
- Home today: Studio tests when logic moves into the shared engine; a related archive isolation test was reported.
- Tone check: fine for all ages

### Look Without Touching
- Area: testing
- Idea: Anything that previews or decides (the rival choosing a move, an experience award calculation, trying on equipment) is tested to leave the game state exactly as it was.
- Why it is worth keeping: Hints, odds and bots can then call the real rules safely.
- Source: 829c0989:archive/dead_tests_2026/test_territorial_grid.py ; 829c0989:tests/unit/progression/test_xp_system.py
- Status then: built
- Home today: Studio rules tests for every preview and legal-move call; not checked.
- Tone check: fine for all ages

### Odds Proven by Trials
- Area: testing
- Idea: Test a chance rule by running it many times: both outcomes must occur, a heavily favoured side must win more than 70% of the time, and a stated preference must show up over 200 trials. Use fixed seeds so the result repeats.
- Why it is worth keeping: It checks what the player experiences, not only the formula.
- Source: 829c0989:archive/dead_tests_2026/test_territorial_grid.py
- Status then: built (unseeded, so it could fail by luck)
- Home today: Studio balance tests; a balance tool exists.
- Tone check: fine for all ages

### Frame Budget Test
- Area: testing
- Idea: A headless run of a busy scene (50 moving hazards, 100 frames) fails if the average frame takes 16.7 milliseconds or more; a companion stress test runs 300 frames.
- Why it is worth keeping: Slowness becomes a failing test before it reaches the handheld.
- Source: 829c0989:archive/dead_tests_2026/test_asteroids_slice.py
- Status then: built (later archived)
- Home today: Studio handheld host, with the real device as the final word; performance is measured, an automated budget test not checked.
- Tone check: fine for all ages

### Honest Placeholder
- Area: workflow
- Idea: Unfinished parts announce themselves, and tests enforce it: the unfinished racing link reports that it is only scaffolding, and unfinished demos must be marked as in progress in the launcher list.
- Why it is worth keeping: It is the cure for the project's habit of presenting stubs as finished work.
- Source: 829c0989:tests/unit/dispatch/test_racing_adapter.py ; 829c0989:tests/test_launcher.py
- Status then: built (applied to only a few stubs)
- Home today: Studio game registry and review checks; not checked.
- Tone check: fine for all ages

### Test Saves Stay Apart
- Area: testing
- Idea: One switch makes the save writer do nothing, so tests and demonstrations cannot overwrite a real player's file.
- Why it is worth keeping: A test run must never be able to cost a child their progress.
- Source: 829c0989:src/shared/persistence/save_manager.py ; 829c0989:tests/unit/persistence/test_save_manager.py
- Status then: partly built (a switch callers must remember; the world report found a screen overwriting a real save)
- Home today: Studio save tests, better done by giving tests their own storage; not checked.
- Tone check: fine for all ages

### Why Does This File Exist
- Area: workflow
- Idea: Keep links in both directions between goals, tasks and files, so one can ask which files a goal touches, or which goals justify a file.
- Why it is worth keeping: It makes dead code and unbacked plans visible.
- Source: 829c0989:src/tools/apj/inventory/task_file_mapper.py
- Status then: partly built (links guessed from text)
- Home today: Developer tooling; parked.
- Tone check: fine for all ages

### Notes With a Use-By
- Area: workflow
- Idea: Messages between helpers carry an expiry time and are cleared when stale, and temporary helpers have a set lifespan and are removed when it ends.
- Why it is worth keeping: Old instructions and idle helpers stop accumulating.
- Source: 829c0989:src/tools/apj/agents/a2a_communication.py ; 829c0989:src/tools/apj/agents/child_agent.py
- Status then: partly built (the wider agent system around it mostly simulated work, per the systems report)
- Home today: Developer tooling; parked.
- Tone check: fine for all ages

## The 12 to salvage first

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

## Recurring lessons from the failures

1. **Tests built what the game never builds.** The roller test attaches a body value real creatures lack. The leaving-ending test sets the parts counter to a value play cannot reach. The systems report found the same pattern for expeditions and breeding. Build test subjects through the real entry point.
2. **Tests passed while testing nothing.** A static count at the final commit finds 22 of 1,251 test functions under `tests/` with no assertion or expected-error check (a few are helpers named like tests). The only test of permanent loss prints a count and asserts nothing. One "no actions left" test ends in an empty statement, and an "action costs one" test subtracts one itself.
3. **Screen-position tests outlive their buttons.** A test clicks where a "wait" button used to be. That spot now holds the gift button, which does nothing without resources, so the test still passes (static reading). Test by action id, not by pixel.
4. **Two owners of one number disagree.** Rest threshold 5 against recovery threshold 50; a settlement's owner held in two places; drawn water and slow water read from different tracks (world report). Give each rule one owner.
5. **A reward that nothing can raise is not a feature.** Home brightness, learned words, the standout report and the next-wave preview had no caller or no source of change. Add a check that every counter can move in play.
6. **Winning conditions need a reachability test.** One of the two ways to win could not happen on the shipped map.
7. **Text promised more than rules did.** "Return tomorrow" with no wait; "observe" with a cost and no result.
8. **Rewrites threw away finished ideas.** Lineage trimming, earned titles, run records and the variety check were deleted within days, and I found no rebuilt version. Move small rules with their tests before replacing a system.
9. **Silent fallbacks hid breakage.** Missing values were replaced by defaults (the roundness default is the clearest case), so nothing failed loudly. Treat an unknown or missing rule field as an error.

## Correction to an earlier report

The systems report says only the derivation of personality traits exists in code, with zone preference as design. The final code also picks a home zone for each idle creature from those traits (patient and incurious to the nursery, aggressive to training, curious to foraging, otherwise training): `829c0989:src/shared/rendering/garden_renderer.py`. Whether creatures visibly walk there was not confirmed.

## Coverage

Counts are approximate where marked. "Outlined" means names, header notes, signatures or test names only, read by static parsing.

| Item | Count | Depth |
|---|---|---|
| Code files ever tracked, excluding environments and build output | 2,436 paths (2,373 Python, 40 C#, 12 batch, 6 Rust, 3 shell, 2 PowerShell) | Inventory |
| Python test paths across history | 383 | Latest version of each of 238 distinct file names outlined |
| Test files at the final commit under `tests/` | 129 files, 1,251 test functions | Scanned for missing assertions |
| Test bodies opened | about 20 files | Mostly selected parts |
| Non-test Python module names | 749 | One header line each generated; 561 read, the rest (screen, drawing, asset and component folders) filtered out |
| Source files opened | about 140 | Mostly filtered to rules, text and thresholds, not full bodies |
| Agent planning and swarm modules | about 45 | Outlined: classes, fields, method names; method bodies unread |
| Rust and C# | 1 Rust file sampled | Others unread (the rendering report covered them) |
| Demos | 3 of 6 sampled | territory pair and soccer; others relied on earlier reports |
| Data files | 1 dialogue file checked | Other data unread |

Remaining unread:

- Most test bodies, including nearly all archived tests; only their names and notes were read.
- Full bodies of the agent planning and swarm modules, and agent prompt or configuration files.
- Archived root, script, final-check and legacy tool code beyond header lines.
- Batch, shell and PowerShell launch and build scripts.
- User interface, rendering and asset modules (covered by the rendering report).
- Earlier versions of files whose latest version was read.
- Databases, pickles, images and other binaries (never loaded), and local settings files (not opened).
- No test result, behaviour or performance claim is verified. "Not found" and "no caller" come from text searches.
