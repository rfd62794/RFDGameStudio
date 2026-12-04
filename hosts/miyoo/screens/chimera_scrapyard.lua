-- Miyoo screen for Chimera Scrapyard: presentation only. It holds no rule: it
-- asks the game for what may be done and what happened, keeps the cursors and
-- writes the words. The words are short for a young reader, and the choice that
-- is highlighted first is one that can be taken, so pressing A plays on.
--
-- The interface, from games/chimera_scrapyard/logic.lua and zones.lua:
--   new_run(seed) -> run
--   enter_zone(run, zone), take_turn(run, action_id, target), salvage(run, slot),
--     equip(run, part_id), repair(run, spent_part_id, slot) -> { state, events };
--     a refusal is the same state and one `invalid` event with a `reason`
--   list_zones(run) -> rows { id, name, rungs }
--   rung_foe(run, zone, rung) -> creature
--   assess_begin(run, zone), assess_step(job, fights) -> job { fights, next,
--     done, result = { win_percent, label } }: the chance against the last foe
--   status(run, side) -> { core, core_max, exposed,
--     parts = { [slot] = { id, name, health, max_health, destroyed } },
--     effects = { lock, brace, evade, staggered, held = { slot } } }
--   fight_status(run) -> { phase, turns_left, salvageable = { slot }, wins }
--   list_moves(run, side), list_skills(run) -> rows { id, name, source_slot,
--     kind, power, uses_left, uses_max (below 0 is unlimited), usable, reason, cost }
--   list_targets(run, action_id) -> rows { target (a slot, "core" or "self"),
--     allowed, reason, hit_chance, glance_chance, part_damage, core_damage, heal }
-- Events: turn_start, move, skill, miss, part_damage, core_damage,
-- part_destroyed, core_exposed, status_applied, action_lost, fight_over.
-- Sides are "player" and "foe"; an event's `side` is the creature acting, or the
-- one it happens to.
-- A run keeps `ladder = { zone_id, rung, rungs, final }` and the spare parts in
-- `bag.items`.

local screen = {}

local SIDES = { "player", "foe" }
local SHORT = {
  head = "HEAD", chest = "CHEST", core = "CORE",
  left_arm = "L ARM", right_arm = "R ARM",
  left_leg = "L LEG", right_leg = "R LEG",
}
local PIPS = {
  head = "HD", chest = "CH",
  left_arm = "LA", right_arm = "RA",
  left_leg = "LL", right_leg = "RL",
}
-- The rules' risk labels in easy words.
local RISK = { Low = "Easy", Moderate = "OK", High = "Hard", Deadly = "Tough" }
-- Words only, from here to the end of the stories: the rules know no names.
-- The opponents of each ladder, rung by rung. `keep` marks a character of the
-- ladder's story, who is always there under that name.
local FOES = {
  rust_yard = {
    { name = "Wobble", theme = "scrap", keep = true,
      hello = "I'm new here too. Be nice!",
      beaten = "Oof. Take a part, I have spares.",
      wins = "I won? I WON!" },
    { name = "Clank", theme = "scrap", keep = true,
      hello = "CLANK! That means hello.",
      beaten = "Clank... that means bye.",
      wins = "CLANK! That means yay!" },
    { name = "Zip", theme = "quicksilver", keep = true,
      hello = "Blink and you miss me!",
      beaten = "Too slow? Me? No way...",
      wins = "Zip! All done!" },
    { name = "Junk Queen", theme = "scrap", keep = true,
      hello = "My yard, my rules. Come on!",
      beaten = "You earned the yard, friend.",
      wins = "Come back stronger, friend." },
  },
  cold_storage = {
    { name = "Shiver", theme = "ice", keep = true,
      hello = "B-b-brr. Hi there!",
      beaten = "Now I'm c-c-cold AND sad.",
      wins = "I warmed up!" },
    { name = "Snowplow", theme = "ice", keep = true,
      hello = "Beep beep! Coming through!",
      beaten = "Stuck again. Push me later.",
      wins = "All clear!" },
    { name = "Skater Sue", theme = "quicksilver", keep = true,
      hello = "Watch my spin!",
      beaten = "Wheee... crash.",
      wins = "Ten out of ten!" },
    { name = "Icebox", theme = "ice",
      hello = "Shut the door! It's cold.",
      beaten = "My door fell off!",
      wins = "Chill. Try again." },
    { name = "Mitten", theme = "ice", keep = true,
      hello = "I only punch softly. Mostly.",
      beaten = "You can keep the mitten.",
      wins = "Soft punch wins!" },
    { name = "Zip", theme = "quicksilver",
      hello = "Me again! Faster now!",
      beaten = "Okay, you're quick too.",
      wins = "Still the fastest!" },
    { name = "Frost Giant", theme = "ice", keep = true,
      hello = "None climb past me. Try.",
      beaten = "Warm hands. Go on up.",
      wins = "Rest. The cold will keep." },
  },
  slag_row = {
    { name = "Kettle", theme = "forge", keep = true,
      hello = "I'm about to boil!",
      beaten = "Pffft. All out of steam.",
      wins = "Tea time!" },
    { name = "Bellows", theme = "forge", keep = true,
      hello = "HUFF. PUFF. HELLO.",
      beaten = "Out... of... puff.",
      wins = "HUFF! Hooray!" },
    { name = "Tongs", theme = "forge", keep = true,
      hello = "Got any parts? Gimme!",
      beaten = "You pinched the pincher!",
      wins = "Mine now!" },
    { name = "Skillet", theme = "forge",
      hello = "Hot pan, coming through!",
      beaten = "I'm toast.",
      wins = "Sizzle!" },
    { name = "Zip", theme = "quicksilver",
      hello = "Last race. Ready?",
      beaten = "You win the race!",
      wins = "Zoom zoom!" },
    { name = "Sparkler", theme = "forge",
      hello = "Ooh, shiny! Let's play!",
      beaten = "Fizz... pop. Bye!",
      wins = "Sparkles for me!" },
    { name = "Anvil", theme = "forge", keep = true,
      hello = "I never move. You will.",
      beaten = "Huh. I moved.",
      wins = "Told you." },
    { name = "Old Ladle", theme = "forge", keep = true,
      hello = "Slow down, young one.",
      beaten = "Well. You didn't slow down.",
      wins = "Slow wins today." },
    { name = "Twin Coals", theme = "forge",
      hello = "We are one bot. Twice!",
      beaten = "We both give up. Twice!",
      wins = "Double win!" },
    { name = "One-Eye Smith", theme = "forge", keep = true,
      hello = "One eye is plenty.",
      beaten = "Well struck. The forge is yours.",
      wins = "Back to the fire with you!" },
  },
}
-- Each theme's other names, and lines any of its opponents may say.
local THEMES = {
  scrap = {
    names = {
      "Sprocket", "Rattles", "Hubcap", "Springy", "Old Hinge",
    },
    hello = {
      "Fresh from the junk pile!", "Mind the rust. It's mine.", "I rattle, therefore I am.",
      "Dibs on your shiny bits!", "Squeak! Oil me later.", "I found a friend! Fight me!",
    },
    beaten = {
      "There goes my best bolt.", "I was held with tape anyway.", "Sweep me up gently.",
      "Good bonk. Very good bonk.", "I'll rebuild by Tuesday.", "Keep it. It never fit me.",
    },
    wins = {
      "Scrap wins! Who knew?", "My tape held!", "Rattle rattle, hooray!",
      "Don't cry. Come again!", "Luck AND rust.", "I'm telling the whole pile.",
    },
  },
  ice = {
    names = {
      "Sleety Pete", "Frostbite Fran", "Brrnard", "Flake", "Igloo Hugo",
    },
    hello = {
      "Wipe your feet. It's slippy.", "Brr-ing it on!", "My nose is an icicle.",
      "Cool to meet you.", "I've been waiting. Brr.", "Careful, I'm freshly frozen.",
    },
    beaten = {
      "I'm all melty now.", "That warmed my gears.", "Slid right into that one.",
      "Put me back in the freezer.", "You're hot stuff. Ouch.", "Snow fair!",
    },
    wins = {
      "Stay frosty, friend.", "Ice work, me!", "Chilled you out!", "Defrost and try again.",
      "Cold hands, happy heart.", "Slippery win!",
    },
  },
  forge = {
    names = {
      "Poker", "Ember Ed", "Clinker", "Molten Molly", "Rivet",
    },
    hello = {
      "Hot hot hot! Hello!", "Mind the sparks!", "I was hammered into shape.",
      "Toasty day for a bonk.", "Stoke the fire! Fight!", "I smell clean parts.",
    },
    beaten = {
      "You doused my spark.", "Bent, not broken. Mostly.", "Back to the anvil for me.",
      "That was a mighty clang.", "My coals need a nap.", "Well forged, friend.",
    },
    wins = {
      "Forged in victory!", "Sizzling!", "The anvil sings for me.", "Too hot to handle!",
      "Cool off and come back.", "Clang! That's the winner.",
    },
  },
  quicksilver = {
    names = {
      "Dash", "Parcel", "Whoosh",
    },
    hello = {
      "Message for you: FIGHT!", "Done yet? We just started.", "I ran here. All of here.",
      "Fast hello! Bye hello!",
    },
    beaten = {
      "Delivery failed.", "I tripped on my own speed.", "Sign here: you won.",
      "Slow clap. Very fast.",
    },
    wins = {
      "Express win!", "Lapped you!", "First class bonk.", "Next day: also me.",
    },
  },
}
-- Each ladder's story: { who, line } at its start, after or before a rung, and
-- when it is done.
local STORY = {
  rust_yard = {
    start = { "Wobble", "My golden bolt is gone!" },
    after = {
      [1] = { "Wobble", "Clank saw it. Ask nicely." },
      [2] = { "Clank", "CLANK! Queen took it. CLANK!" },
      [3] = { "Zip", "She keeps it on her crown." },
    },
    before = {
      [4] = { "Junk Queen", "This? It was lying about." },
    },
    done = { "Wobble", "My bolt! You're my hero." },
  },
  cold_storage = {
    start = { "Shiver", "I saw a warm light up there." },
    after = {
      [2] = { "Snowplow", "I tried to plow to it. Stuck." },
      [4] = { "Sue", "The Giant sits right on it." },
      [5] = { "Mitten", "He gets cold too, you know." },
    },
    before = {
      [7] = { "Frost Giant", "It is the last warm thing." },
    },
    done = { "Frost Giant", "Sit by it. There is room." },
  },
  slag_row = {
    start = { "Kettle", "The big fire is going out!" },
    after = {
      [2] = { "Bellows", "Huff... can't blow alone." },
      [4] = { "Tongs", "I took the coal. Sorry!" },
      [6] = { "Anvil", "The Smith trusts no one." },
      [8] = { "Old Ladle", "He is tired, not mean." },
    },
    before = {
      [10] = { "One-Eye Smith", "Show me you can tend it." },
    },
    done = { "Kettle", "We all take turns now!" },
  },
}
-- Hints tell where lost things are: off until the lost things can be played.
local HINTS = false
-- Keeps the line picks of the three kinds apart.
local KINDS = { hello = 1, beaten = 2, wins = 3 }
local TITLE_MENU = { "New game", "Continue", "Gallery", "Credits", "Quit Game" }
-- The question before a saved run is written over.
local SURE_MENU = { "No, go back", "Yes" }
local TITLE_PROMPT = "PRESS START"
-- Where the crowd's bots stand in the yard.
local CROWD_X = { 270, 390, 505 }
local CROWD_Y = 270
-- The credits page's lines.
local CREDITS = {
  "Chimera Mech Scrap Crawl",
  "Designer: Robert Dugger",
  "Engineers: Claude & Devin",
  "RFD Game Studio",
  "Thanks for playing!",
}
-- The picture story New game plays: its steps and picture count are STORY_PATH,
-- generated into story_path.lua by scripts/scrapyard_story_path.py from
-- docs/design/scrapyard_mvp/scenes.yaml. Picture n of the story is the backdrop
-- story_NN, drawn by hosts/miyoo/scripts/story_art.py from the same file.
local STORY_STEPS, STORY_PAGES = STORY_PATH.steps, STORY_PATH.pages
local STORY_NAMES = { clank = "Clank", zip = "Zip", queen = "Junk Queen" }
-- The story's scenes as the gallery lists them, in story order. A scene is
-- seen once its last picture was shown; that is kept in the record's `heard`
-- set under "story.<scene>", beside the talk ids (no save version of its own).
local STORY_BEATS = {}
for _, row in ipairs(STORY_STEPS) do
  if row.kind == "scene" then STORY_BEATS[#STORY_BEATS + 1] = row end
end
-- Dev only: a host or test may set SCRAPYARD_DEV = { show_all_beats = true } to
-- list every beat, seen or not. Nothing sets it in the shipped game.
local function show_all_beats()
  return type(SCRAPYARD_DEV) == "table" and SCRAPYARD_DEV.show_all_beats == true
end
local function beat_key(row) return "story." .. row.scene end
-- The beats the gallery may list: only those already seen (all, in dev).
local function seen_beats(s)
  local rows = {}
  for _, row in ipairs(STORY_BEATS) do
    if show_all_beats() or s.record.heard[beat_key(row)] == true then rows[#rows + 1] = row end
  end
  return rows
end
-- Notes the scene on screen as seen once its last picture is up.
local function see_beat(s)
  if s.mode ~= "story" then return end
  for _, row in ipairs(STORY_BEATS) do
    if s.page == row.last then
      s.record.heard[beat_key(row)] = true
      return
    end
  end
end
-- A part's picture id; defined further down, the crowd's bots need it first.
local picture
-- Whether a part the story says is not there is never shown; defined further
-- down, the action list needs it first.
local hidden_part
local MENU = { "Fight", "Skill", "Look", "Quit" }
-- Where holding A plays on: the story, talk and the fight. Never where a
-- choice matters.
local HOLD = { story = true, talk = true, events = true, menu = true, list = true, targets = true }
local LOST_MENU = { "Try again", "Ladders", "New robot" }
local STORY_LOST_MENU = { "Try again" }
local CARD_MENU = { "Fight", "Inspect" }
local PAGE = 4
-- The widest line the host writes whole, and the widest title of a grid cell
-- that shows its uses beside it.
local WIDE = 39
local NARROW = 12
-- The menu counts the turns down from here.
local COUNTDOWN = 10
-- Fights assessed for each tick, so that buttons stay quick on the handheld.
local BATCH = 5
-- A part below this share of its health is worth fixing without being asked.
local WORTH_FIXING = 70

-- What each lasting effect is called.
local TAGS = {
  { key = "brace", word = "blocking" },
  { key = "lock", word = "aiming" },
  { key = "evade", word = "dodging" },
  { key = "staggered", word = "wobbly" },
}

-- Reasons the rules give, in easy words.
local REASONS = {
  ["core not exposed"] = "CORE is shut. Break the CHEST!",
  ["part destroyed"] = "That part is broken.",
  ["not damaged"] = "That part is not hurt.",
  ["no uses left"] = "All used up. Pick another.",
  ["core too low"] = "Your CORE is too low.",
  ["nothing to repair"] = "Nothing to fix yet.",
  ["core at full health"] = "Your CORE is full.",
  ["limb held"] = "That part is stuck.",
}

-- A refusal's reason as a sentence.
local function sentence(reason)
  if not reason or reason == "" then return "Not now." end
  return REASONS[reason] or reason:sub(1, 1):upper() .. reason:sub(2) .. "."
end

-- The reason a call was refused, or nil if it was not.
local function refusal_of(result)
  local first = result.events[1]
  if first and first.type == "invalid" then return sentence(first.reason) end
  return nil
end

-- Makes a rules call that changes the run. False, with the reason shown, if the
-- rules refuse it.
local function change(s, result)
  s.refusal = refusal_of(result)
  if s.refusal then return false end
  s.run = result.state
  return true
end

local function zone_name(s, id)
  for _, zone in ipairs(s.zones) do
    if zone.id == id then return zone.name end
  end
  return id
end

local function cleared_count(s)
  local n = 0
  for _, zone in ipairs(s.zones) do
    if s.cleared[zone.id] then n = n + 1 end
  end
  return n
end

-- A number from the run's seed, for choices that are only words.
local function drawn(s, salt, count)
  return lcg_mix(s.run.seed, salt) // 256 % count + 1
end

-- The names standing on a ladder in this run: a story character keeps its rung,
-- any other may be another of its theme, the same all run and none twice.
local function roster(s, zone)
  local rows = FOES[zone]
  if not rows then return {} end
  local number = 0
  for i, row in ipairs(s.zones) do
    if row.id == zone then number = i end
  end
  local names, taken = {}, {}
  for _, foe in ipairs(rows) do
    if foe.keep then taken[foe.name] = true end
  end
  for rung, foe in ipairs(rows) do
    local name = foe.name
    if not foe.keep then
      local choices = { foe.name }
      for _, other in ipairs(THEMES[foe.theme].names) do choices[#choices + 1] = other end
      local at = drawn(s, number * 100 + rung, #choices)
      for _ = 1, #choices do
        if not taken[choices[at]] then break end
        at = at % #choices + 1
      end
      name = choices[at]
      taken[name] = true
    end
    names[rung] = name
  end
  return names
end

-- What the opponent of a rung says: its own line, if it is the one named for the
-- rung, or one of its theme's, and never the line said last of that kind.
local function line_of(s, zone, rung, kind)
  local foe = FOES[zone] and FOES[zone][rung]
  if not foe then return nil end
  local who = roster(s, zone)[rung]
  local pool = {}
  if who == foe.name then pool[1] = foe[kind] end
  for _, line in ipairs(THEMES[foe.theme][kind]) do pool[#pool + 1] = line end
  local at = drawn(s, s.run.fight_no * 8 + KINDS[kind], #pool)
  if pool[at] == s.last[kind] then at = at % #pool + 1 end
  s.last[kind] = pool[at]
  return { line = pool[at], who = who }
end

-- The chapter a ladder is: its place in the zones list.
local function zone_chapter(s, zone)
  for i, row in ipairs(s.zones) do
    if row.id == zone then return i end
  end
  return 1
end

-- Story names that are short for a name in the talk file.
local FULL_NAME = { Sue = "Skater Sue" }

-- The id a shown name is in the talk file, or nil when the file is not loaded
-- or has no one by that name on this ladder: those words stay the screen's own.
local function who_id(s, name, zone)
  if s.speech == nil or name == nil then return nil end
  return dialogue_who(s.speech, FULL_NAME[name] or name, zone_chapter(s, zone))
end

-- A story moment of a ladder, the first time it comes in a game. A speaker the
-- talk file covers says the file's words instead.
local function moment(s, zone, when, rung)
  local story = STORY[zone]
  local entry = story and story[when]
  if entry and rung then entry = entry[rung] end
  local key = zone .. " " .. when .. " " .. (rung or "")
  if not entry or s.said[key] or who_id(s, entry[1], zone) then return nil end
  s.said[key] = true
  return { who = entry[1], line = entry[2] }
end

-- Adds whichever of the lines there are to `list`.
local function add_said(list, ...)
  for i = 1, select("#", ...) do
    local said = select(i, ...)
    if said then list[#list + 1] = said end
  end
end

-- Says each of `talk`, one press each, and then goes on to the mode `after`.
local function say(s, talk, after)
  if #talk == 0 then
    s.mode, s.cursor = after, 1
  else
    s.mode, s.talk, s.at, s.after = "talk", talk, 1, after
  end
end

-- The name on the rung just fought or about to be fought.
local function foe_of(s)
  local ladder = s.run and s.run.ladder
  if ladder then return roster(s, ladder.zone_id)[ladder.rung] end
  local story = s.run and s.run.story
  if story and story.fight then return STORY_NAMES[story.fight] end
  return nil
end

-- A picked talk's pages, each a said of the page's speaker and its lines,
-- added to `list`. `opts` is passed to `dialogue_pages` (a choice's `reply`).
local function add_talk(s, list, talk, opts)
  for _, page in ipairs(dialogue_pages(s.speech, talk, opts)) do
    list[#list + 1] = { who = page.name, lines = page.lines }
  end
end

-- The situation words that fit before a fight: wearing an arm taken from the
-- opponent (the file's words for it speak of an arm), or a whole set of one
-- brand. A part like one of theirs that was never theirs does not count.
local function wear_situations(s, name)
  local found, brand, same = {}, nil, true
  for slot, part in pairs(s.run.player.parts) do
    if (slot == "left_arm" or slot == "right_arm") and part.taken_from == name
      and found[1] == nil then
      found[#found + 1] = "wear_their_part"
    end
    if part.brand == nil then
      same = false
    elseif brand == nil then
      brand = part.brand
    elseif part.brand ~= brand then
      same = false
    end
  end
  if same and brand then found[#found + 1] = "wear_brand_set" end
  return found
end

-- The key in the run's told lines for a rival who has beaten you.
local function lost_key(name)
  return "lost " .. (name or "")
end

-- The situation words a turn's events give: what broke, what is open, what
-- was healed or blocked, the same move twice, a long fight, a low core.
local function situations_of(s, events)
  local found, seen = {}, {}
  local function note(when)
    if not seen[when] then seen[when] = true; found[#found + 1] = when end
  end
  for _, event in ipairs(events) do
    if event.type == "part_destroyed" then
      if event.side == "foe" then
        if event.slot == "left_arm" or event.slot == "right_arm" then
          note("you_broke_arm")
        elseif event.slot == "left_leg" or event.slot == "right_leg" then
          note("you_broke_leg")
        elseif event.slot == "head" then
          note("you_broke_head")
        end
      else
        note("they_broke_yours")
      end
    elseif event.type == "core_exposed" then
      note(event.side == "foe" and "their_core_open" or "your_core_open")
    elseif event.type == "status_applied" and event.side == "player" then
      if event.status == "repair" or event.status == "restore" then
        note("you_healed")
      end
    elseif event.type == "part_damage" and event.side == "player" and event.glancing then
      note("you_blocked")
    end
  end
  if s.action and s.action.id == s.prev_action then note("same_move") end
  if s.run.turn_no >= 6 then note("long_fight") end
  local you = status(s.run, "player")
  if you.core_max > 0 and you.core * 100 <= you.core_max * 30 then
    note("your_core_low")
    s.low_fight = true
  end
  if #found == 0 then return nil end
  return found
end

-- Opens the fight just begun: the story's moment if one is due, then the
-- opponent's hello — for someone the talk file knows, the waking words if due
-- and one whole exchange, most specific first; a line of the screen's own
-- words otherwise.
local function greet(s)
  if s.run.story and s.run.story.fight then
    local talk = {}
    if not s.said.story_hint then
      s.said.story_hint = true
      talk[1] = { who = "Handler", line = "Break CHEST, then hit CORE." }
    end
    say(s, talk, "card")
    return
  end
  local zone, rung = s.run.ladder.zone_id, s.run.ladder.rung
  local talk = {}
  if rung == 1 then add_said(talk, moment(s, zone, "start")) end
  add_said(talk, moment(s, zone, "before", rung))
  local name = foe_of(s)
  local who = who_id(s, name, zone)
  if who then
    local chapter = zone_chapter(s, zone)
    if rung == 1 then
      add_talk(s, talk,
        dialogue_pick(s.speech, { who = who, chapter = chapter, beat = "wake" }))
    end
    local situations = wear_situations(s, name)
    if s.said[lost_key(name)] then
      table.insert(situations, 1, "rematch_after_loss")
    end
    -- The `lost` and `change` beats wait for the lost things to be playable.
    add_talk(s, talk, dialogue_pick(s.speech, {
      who = who,
      chapter = chapter,
      beat = { "meet", "trust" },
      situation = #situations > 0 and situations or nil,
      moment = s.met_before and { "rematch", "arrive", "hello" } or { "arrive", "hello" },
      character = true,
    }))
  else
    add_said(talk, line_of(s, zone, rung, "hello"))
  end
  say(s, talk, "card")
end

local function new_seed()
  return math.random(1, 1000000000)
end

-- The crowd's own numbers: a small generator the title alone advances, seeded
-- once from the game's seed. The run's numbers are never touched.
local function luck_pick(s, rows)
  s.luck = (s.luck * 1103515245 + 12345) % 2147483648
  return rows[s.luck // 256 % #rows + 1]
end

-- One bot of the crowd: a part of each slot, picked at random from the whole
-- parts list.
local function crowd_bot(s)
  local bot = { parts = {}, names = {}, pose = "idle", view = "front", broken = {} }
  for _, slot in ipairs(s.slots) do
    local rows = s.by_slot[slot]
    if rows then
      local part = luck_pick(s, rows)
      bot.parts[#bot.parts + 1] = picture(part.id)
      bot.names[#bot.names + 1] = part.name
    end
  end
  return bot
end

-- Three bots in the yard, rolled each time the title's first page is entered.
local function crowd(s)
  s.crowd = {}
  for _, x in ipairs(CROWD_X) do
    s.crowd[#s.crowd + 1] = { figure = crowd_bot(s), x = x, y = CROWD_Y }
  end
end

-- ==== saving ================================================================
-- These are defined further down; the save helpers before them call them.
local to_title, to_ladders, settle, resume_story

-- Whether this screen was loaded with the save shape and the framework's
-- save support. Without them the game plays exactly as before, only nothing
-- is ever packed or offered back.
local SAVING = type(SCRAPYARD_SAVE) == "table"
  and type(Framework) == "table"
  and type(Framework.save) == "table"

-- A saved run to go on with: text packed by `keep` or read at the start.
local function has_run_save(s)
  return s.save ~= nil and s.save.run ~= nil
end

-- The title menu's dim rows, which cannot be picked: Continue is dim while
-- there is no saved run.
local function dim_list(s)
  if has_run_save(s) then return {} end
  return { 2 }
end

local function dimmed(s, at)
  for _, row in ipairs(dim_list(s)) do
    if row == at then return true end
  end
  return false
end

-- The record remembers a part once it has been seen on any robot.
local function note_parts(s, creature)
  if not creature then return end
  for _, part in pairs(creature.parts) do
    s.record.discovered[part.id] = true
  end
end

-- A new robot's parts are found and owned from the start of a run.
local function note_robot(s)
  note_parts(s, s.run.player)
  for _, part in pairs(s.run.player.parts) do
    s.record.collected[part.id] = true
  end
end

-- The foe just met: its parts are found, its name is one met.
local function note_fight(s)
  note_parts(s, s.run.foe)
  local ladder = s.run.ladder
  if ladder then
    local who = roster(s, ladder.zone_id)[ladder.rung]
    if who then s.record.met[who] = true end
  end
  local story = s.run.story
  if story and story.fight then s.record.met[STORY_NAMES[story.fight]] = true end
end

-- Packs what changed, so the view's `save` always holds the run's text and
-- the record's. A kind that stayed the same reads as the same text and the
-- host leaves its file alone.
local function keep(s)
  if not SAVING then return end
  -- A save too new to read is never offered back, so its file is left as is.
  if s.run and not s.newer then
    s.save.run = SCRAPYARD_SAVE.pack_run(s)
    if s.broken.run then
      s.broken.run = nil
      s.note = "The broken save will be replaced."
    end
  end
  if not s.record_newer then
    s.save.record = SCRAPYARD_SAVE.pack_record(s.record)
    if s.broken.record then
      s.broken.record = nil
      s.note = "The broken save will be replaced."
    end
  end
end

-- Back into a saved run, where it was: mid-fight, at a rest, on the ladders
-- or at its end.
local function resume(s)
  local ok, saved = SCRAPYARD_SAVE.unpack_run(s.save.run)
  if not ok then
    s.save.run = nil
    s.broken.run = true
    s.note = "Saved game is broken."
    to_title(s, 2)
    return
  end
  s.flags, s.told = {}, 0
  s.run, s.entry = saved.run, saved.entry
  s.cleared, s.said, s.last = saved.cleared, saved.said or {}, saved.last or {}
  s.guided, s.note = true, nil
  if s.run.story then
    resume_story(s)
    return
  end
  if s.run.phase == "idle" then
    to_ladders(s)
  elseif s.run.phase == "fight" then
    s.mode, s.cursor, s.queue = "menu", 1, {}
    -- Whether this fight was clean so far was not saved: do not claim it was.
    s.hurt_fight = true
  else
    settle(s)
  end
end

-- Whether a saved run can be taken up and shown without an error, tried on a
-- copy of the screen: a save that reads well but cannot be played is as
-- broken as one that cannot be read, and the real screen is never touched.
local function playable(s, text)
  local trial = {}
  for key, value in pairs(s) do trial[key] = value end
  trial.save = { run = text }
  trial.broken = {}
  trial.record = SCRAPYARD_SAVE.read_record(s.record)
  return (pcall(function()
    resume(trial)
    screen.view(trial)
  end)) and trial.run ~= nil
end

function to_title(s, page)
  s.mode, s.refusal, s.inspect = "title", nil, nil
  s.cursor = has_run_save(s) and 2 or 1
  s.page = page or 1
  if s.page == 1 then crowd(s) end
end

-- The ladder list, on the first ladder still to climb, with the chances worked
-- out afresh for the robot as it is now.
function to_ladders(s)
  s.mode, s.refusal, s.inspect, s.queue = "ladders", nil, nil, {}
  s.pick, s.jobs = 1, {}
  for i = #s.zones, 1, -1 do
    local id = s.zones[i].id
    s.jobs[id] = assess_begin(s.run, id)
    if not s.cleared[id] then s.pick = i end
  end
end

local function new_robot(s)
  s.flags, s.told = {}, 0
  s.run = new_run(new_seed())
  note_robot(s)
  to_ladders(s)
end

-- Starts the next fight of a ladder.
local function climb(s, zone)
  if not change(s, enter_zone(s.run, zone)) then return end
  s.mode, s.cursor, s.queue = "menu", 1, {}
  s.names, s.offer, s.action, s.inspect, s.jobs = {}, nil, nil, nil, {}
  s.met_before = s.record.met[foe_of(s)] == true
  s.hurt_fight, s.low_fight, s.prev_action = nil, nil, nil
  if s.speech then s.speech.remarked = -3 end
  s.said.remarks = nil
  note_fight(s)
  greet(s)
end

-- Puts the robot back as it was when it started the ladder it just lost. The
-- run's fight count goes on, so the same foes are met with new luck.
local function back_to_start(s)
  local again = {}
  for key, value in pairs(s.entry) do again[key] = value end
  again.fight_no = s.run.fight_no
  s.run = again
end

-- The actions on offer in the list that is open.
local function actions(s)
  if s.list == "skills" then return list_skills(s.run) end
  local moves = list_moves(s.run, "player")
  if not hidden_part(s, "player", "right_arm") then return moves end
  -- Moves of the arm that is not there are not offered at all: a robot with no
  -- right arm has no Piston Slam, broken or otherwise.
  local out = {}
  for _, move in ipairs(moves) do
    if move.source_slot ~= "right_arm" then out[#out + 1] = move end
  end
  return out
end

local function uses(action)
  if action.uses_max < 0 then return "" end
  return string.format("%d/%d", action.uses_left, action.uses_max)
end

-- The side a target row is on: a repair skill picks among your own parts, "self"
-- is you, and every other row is the foe's.
local function aimed_side(s, row)
  if row.target == "self" or (s.list == "skills" and s.action.kind == "repair") then
    return "player"
  end
  return "foe"
end

-- The row of `rows` to highlight first, and how good it is: the biggest heal,
-- or the most damage to expect, the core's counted three times since an empty
-- core wins.
local function best_target(rows)
  local pick, best = 1, nil
  for i, row in ipairs(rows) do
    local value
    if row.allowed and row.heal and row.heal > 0 then
      value = row.heal
    elseif row.allowed then
      value = row.hit_chance * (row.part_damage + 3 * row.core_damage)
    end
    if value and (not best or value > best) then pick, best = i, value end
  end
  return pick, best or 0
end

-- The target rows of an action as they are shown: a row for a part the story
-- says is not there is not offered, the way the figure, the pips and the move
-- list already hide it. One array, so the row a confirm acts on is the row the
-- aim sits on in what is drawn. Rules targetability is unchanged: only the
-- story's missing stand-in is hidden, a part really broken in a fight keeps
-- its row and says so.
local function visible_targets(s, action_id)
  local rows = list_targets(s.run, action_id)
  local out = {}
  for _, row in ipairs(rows) do
    if not hidden_part(s, aimed_side(s, row), row.target) then out[#out + 1] = row end
  end
  return out
end

-- The place in the list to highlight first: the strongest move that can be used
-- now, or else the first thing that can be.
local function best_action(s)
  local pick, best
  for i, action in ipairs(actions(s)) do
    if action.usable then
      local value = 0
      if s.list == "moves" and action.power > 0 then
        local _, found = best_target(list_targets(s.run, action.id))
        value = found
      end
      if not best or value > best then pick, best = i, value end
    end
  end
  return pick or 1
end

local function part_name(s, side, slot)
  if slot == "core" then return "Core" end
  return status(s.run, side).parts[slot].name
end

local function health_of(part)
  if part.destroyed then return "broken" end
  return string.format("%d/%d", part.health, part.max_health)
end

-- Short words for what is going on with one side, or nil for nothing.
local function tags(state, side)
  local found = {}
  if state.exposed then found[#found + 1] = "open" end
  for _, tag in ipairs(TAGS) do
    local value = state.effects[tag.key]
    if value == true or (type(value) == "number" and value > 0) then
      found[#found + 1] = tag.word
    end
  end
  for _, slot in ipairs(state.effects.held) do
    found[#found + 1] = "stuck " .. PIPS[slot]
  end
  if #found == 0 then return nil end
  local lead = side == "player" and "You: " or "Foe: "
  local line = lead .. table.concat(found, ", ")
  if #line > WIDE then line = lead .. table.concat(found, " ") end
  if #line > WIDE then line = line:sub(1, WIDE) end
  return line
end

-- Names are read before a turn, while every action is still listed.
local function remember_names(s)
  s.names = {}
  for _, side in ipairs(SIDES) do
    for _, move in ipairs(list_moves(s.run, side)) do
      s.names[side .. move.id] = move.name
    end
  end
  for _, skill in ipairs(list_skills(s.run)) do
    s.names["player" .. skill.id] = skill.name
  end
end

local function whose(side)
  return side == "player" and "Your" or "Foe"
end

local function name_of(s, event)
  return s.names[(event.side or "") .. event.id] or s.skill_names[event.id] or event.id
end

-- "You block" or "Foe blocks".
local function acts(side, yours, theirs)
  if side == "player" then return "You " .. yours end
  return "Foe " .. theirs
end

local STATUS_WORDS = {
  lock = function(e) return acts(e.side, "aim", "aims") .. " well!" end,
  brace = function(e) return acts(e.side, "get", "gets") .. " ready to block." end,
  evade = function(e) return acts(e.side, "get", "gets") .. " ready to dodge." end,
  repair = function(e)
    return string.format("%s %s heals %d.", whose(e.side), SHORT[e.slot], e.amount)
  end,
  restore = function(e) return string.format("%s CORE heals %d.", whose(e.side), e.amount) end,
  held = function(e) return string.format("%s %s is stuck!", whose(e.side), SHORT[e.slot]) end,
  staggered = function(e) return acts(e.side, "wobble", "wobbles") .. "!" end,
}

-- The line for each kind of event; a kind not listed has nothing to say.
local WORDS = {
  move = function(s, e)
    return string.format("%s: %s!", e.side == "player" and "You" or "Foe", name_of(s, e))
  end,
  skill = function(s, e)
    return string.format("%s %s.", acts(e.side, "use", "uses"), name_of(s, e))
  end,
  miss = function(_, e) return acts(e.side, "miss", "misses") .. "." end,
  part_damage = function(_, e)
    return string.format("%s %s takes %d%s.", whose(e.side), SHORT[e.slot], e.amount,
      e.glancing and " (just a bit)" or "")
  end,
  core_damage = function(_, e)
    if e.source == "skill_cost" then
      return string.format("%s %d CORE.", acts(e.side, "use", "uses"), e.amount)
    elseif e.source == "recoil" then
      return string.format("Bump! %s CORE takes %d.", whose(e.side), e.amount)
    end
    return string.format("%s CORE takes %d.", whose(e.side), e.amount)
  end,
  part_destroyed = function(_, e)
    return string.format("%s %s broke!", whose(e.side), SHORT[e.slot])
  end,
  core_exposed = function(_, e)
    if e.side == "foe" then return "Foe CORE is open! Hit it!" end
    return "Your CORE is open!"
  end,
  status_applied = function(_, e)
    local words = STATUS_WORDS[e.status]
    if words then return words(e) end
    return string.format("%s: %s.", whose(e.side), e.status)
  end,
  action_lost = function(s, e)
    local line = string.format("%s %s did not work.", whose(e.side), name_of(s, e))
    if #line <= WIDE then return line end
    return string.format("%s move did not work.", whose(e.side))
  end,
  fight_over = function(_, e)
    local line = e.result == "won" and "YOU WIN!" or "Good try!"
    if e.reason == "turn_limit" then return "Time is up. " .. line end
    return line
  end,
}

local function salvageable(s)
  return fight_status(s.run).salvageable
end

-- The slots whose fitted part is hurt but standing, the worst hurt first.
local function hurt_slots(s)
  local parts = status(s.run, "player").parts
  local found = {}
  for order, slot in ipairs(s.slots) do
    local part = parts[slot]
    if not part.destroyed and part.health < part.max_health then
      found[#found + 1] = {
        slot = slot, order = order, share = part.health * 100 // part.max_health,
      }
    end
  end
  table.sort(found, function(a, b)
    if a.share ~= b.share then return a.share < b.share end
    return a.order < b.order
  end)
  return found
end

-- The spare parts the rules can be asked for, the most worn first. The rules
-- know a spare by its id and take the first of that id.
local function spares(s)
  local found, seen = {}, {}
  for order, item in ipairs(s.run.bag.items or {}) do
    if not seen[item.id] then
      seen[item.id] = true
      found[#found + 1] = {
        id = item.id, name = item.name, slot = item.slot, order = order,
        health = math.max(0, item.health), max_health = item.max_health,
        destroyed = item.health <= 0,
      }
    end
  end
  table.sort(found, function(a, b)
    if a.health ~= b.health then return a.health < b.health end
    return a.order < b.order
  end)
  return found
end

-- The spare to put where a part is broken: its place in `spares`, or nil.
local function wanted_swap(s, held)
  local parts = status(s.run, "player").parts
  local pick
  for i, spare in ipairs(held) do
    if parts[spare.slot].destroyed and not spare.destroyed then pick = i end
  end
  return pick
end

-- Between fights, on the button that helps most: swap out a broken part, fix a
-- badly hurt one, or go on.
local function to_camp(s)
  s.mode, s.refusal = "camp", nil
  local held, hurt = spares(s), hurt_slots(s)
  if wanted_swap(s, held) then
    s.cursor = 3
  elseif #held > 0 and hurt[1] and hurt[1].share < WORTH_FIXING then
    s.cursor = 2
  else
    s.cursor = 1
  end
end

-- The part to offer first: the one that is most better than yours.
local function best_salvage(s)
  local mine = status(s.run, "player").parts
  local theirs = status(s.run, "foe").parts
  local pick, best = 1, nil
  for i, slot in ipairs(salvageable(s)) do
    local gain = theirs[slot].health - math.max(0, mine[slot].health)
    if not best or gain > best then pick, best = i, gain end
  end
  return pick
end

local function continue_story(s)
  local story = s.run.story
  if story.fight == "clank" then
    change(s, story_take_part(s.run, "arm_pile"))
    s.record.collected.arm_pile = true
    s.record.discovered.arm_pile = true
  end
  story = s.run.story
  local page = story.after_page or STORY_PAGES
  story.page, story.fight, story.after_page = page, nil, nil
  s.page, s.mode, s.cursor = page, "story", 1
end

-- Where the screen goes once the last event has been read.
function settle(s)
  s.refusal = nil
  if s.run.story and s.run.story.fight then
    if s.run.phase == "won" then
      continue_story(s)
    elseif s.run.phase == "lost" then
      s.mode, s.cursor = "lost", 1
    else
      s.mode, s.cursor = "menu", 1
    end
    return
  end
  if s.run.phase == "won" then
    if s.run.ladder and s.run.ladder.final then
      s.cleared[s.run.ladder.zone_id] = true
      s.record.cleared[s.run.ladder.zone_id] = true
    end
    if #salvageable(s) > 0 then
      s.mode, s.pick = "salvage", best_salvage(s)
    else
      to_camp(s)
    end
  elseif s.run.phase == "lost" then
    local ladder = s.run.ladder
    if ladder then
      s.said[lost_key(roster(s, ladder.zone_id)[ladder.rung])] = true
    end
    s.mode, s.cursor = "lost", 1
  else
    s.mode, s.cursor = "menu", 1
  end
end

-- Brings one side of the picture up to date with one event, from the numbers the
-- event itself reports.
local function show(shown, event)
  local state = event.side and shown[event.side]
  if not state then return end
  local kind = event.type
  if kind == "core_damage" then
    state.core = event.core
  elseif kind == "part_damage" then
    state.parts[event.slot].health = event.health
  elseif kind == "part_destroyed" then
    state.parts[event.slot].destroyed = true
  elseif kind == "core_exposed" then
    state.exposed = true
  elseif kind == "status_applied" then
    if event.status == "repair" then
      local part = state.parts[event.slot]
      part.health = part.health + event.amount
    elseif event.status == "restore" then
      state.core = state.core + event.amount
    elseif event.status == "held" then
      state.effects.held[#state.effects.held + 1] = event.slot
    elseif event.status == "staggered" then
      state.effects.staggered = true
    else
      state.effects[event.status] = event.amount
    end
  end
end

-- One side as the screen shows it: while a turn is being told, only what has been
-- said has happened.
local function state_of(s, side)
  if s.mode == "events" then return s.shown[side] end
  return status(s.run, side)
end

-- The battle view's data from ui.yaml: the card's title, the stance each
-- thing in a fight puts a creature in, and the foreground rows. Read once at
-- the start; a block or a key missing is an error then, not in the middle of a
-- fight. No stance or picture name is written in this script.
local STANCE_KEYS = {
  "rest", "braced", "guard_move", "skill_attack", "miss_defender", "impact_defender",
  "hurt", "won", "lost",
}
local MOVE_SLOTS = {
  "head", "chest", "left_arm", "right_arm", "left_leg", "right_leg", "core",
}

local function battle_view_data(ui)
  local data = type(ui) == "table" and ui.battle_view
  if type(data) ~= "table" then error("ui.yaml: battle_view is missing", 0) end
  local function need(value, kind, where)
    if type(value) ~= kind then
      error(string.format("ui.yaml: battle_view.%s is missing or not a %s", where, kind), 0)
    end
    return value
  end
  local out = { card_title = need(data.card_title, "string", "card_title") }
  local stances = need(data.stances, "table", "stances")
  out.stances = { move = {} }
  for _, key in ipairs(STANCE_KEYS) do
    out.stances[key] = need(stances[key], "string", "stances." .. key)
  end
  local moves = need(stances.move, "table", "stances.move")
  for _, slot in ipairs(MOVE_SLOTS) do
    out.stances.move[slot] = need(moves[slot], "string", "stances.move." .. slot)
  end
  local foreground = need(data.foreground, "table", "foreground")
  out.foreground = { rows = {} }
  for i, row in ipairs(need(foreground.rows, "table", "foreground.rows")) do
    local where = "foreground.rows." .. i
    local requires, frames = {}, {}
    for _, flag in ipairs(need(row.requires, "table", where .. ".requires")) do
      requires[#requires + 1] = flag
    end
    for _, frame in ipairs(need(row.frames, "table", where .. ".frames")) do
      frames[#frames + 1] = frame
    end
    out.foreground.rows[i] = { id = row.id, requires = requires, frames = frames }
  end
  return out
end

local function other_side(side)
  return side == "player" and "foe" or "player"
end

-- Whether a core damage or a miss is something the actor did to the other
-- side: recoil and a skill's cost land on the actor and are never a blow.
local function blow_on(event, side)
  local kind = event.type
  if kind == "part_damage" then return event.side ~= side end
  if kind == "core_damage" then
    return event.side ~= side and event.source ~= "recoil" and event.source ~= "skill_cost"
  end
  return kind == "miss" and event.side == side
end

-- The action a `move` or `skill` event at `at` starts: who acts, the part the
-- blow leaves from, and the stance it puts them in. A skill followed by damage
-- or a miss on the other side is an attack.
local function begin_action(s, events, at)
  local event = events[at]
  local stances = s.bv.stances
  local action = { side = event.side, from = "core" }
  if event.type == "move" then
    action.from = event.source_slot or "core"
    if event.kind == "guard" or event.kind == "utility" then
      action.stance = stances.guard_move
    else
      action.stance = stances.move[event.source_slot] or stances.rest
    end
  else
    action.stance = stances.guard_move
    for later = at + 1, #events do
      local next_event = events[later]
      local kind = next_event.type
      if kind == "move" or kind == "skill" or kind == "action_lost" or kind == "fight_over" then
        break
      end
      if blow_on(next_event, event.side) then
        action.stance = stances.skill_attack
        break
      end
    end
  end
  return action
end

local function act(s, target)
  remember_names(s)
  local before = { player = status(s.run, "player"), foe = status(s.run, "foe") }
  local turn = take_turn(s.run, s.action.id, target)
  if not change(s, turn) then return end
  s.queue = {}
  local ladder = s.run.ladder
  local who = ladder and who_id(s, foe_of(s), ladder.zone_id)
  local over = false
  local acting, struck, missed
  for at, event in ipairs(turn.events) do
    local kind = event.type
    if kind == "move" or kind == "skill" then
      acting, struck, missed = begin_action(s, turn.events, at), false, false
    elseif kind == "action_lost" or kind == "fight_over" then
      acting, struck, missed = nil, false, false
    elseif not acting and (kind == "part_damage" or kind == "miss"
      or (kind == "core_damage" and event.source ~= "recoil" and event.source ~= "skill_cost")) then
      -- A blow with no move told before it: whoever is not hit made it.
      acting = {
        side = kind == "miss" and event.side or other_side(event.side),
        from = "core", stance = s.bv.stances.rest,
      }
    end
    local words = WORDS[event.type]
    if words then
      local entry = { line = words(s, event), event = event, act = acting }
      if acting then
        if kind == "miss" then
          missed = true
        elseif not struck and blow_on(event, acting.side)
          and (kind == "part_damage" or event.source == "direct") then
          struck = true
          entry.phase = "impact"
          entry.impact = {
            by = acting.side == "player" and "mine" or "theirs",
            from = acting.from,
            to = kind == "part_damage" and event.slot or "core",
            amount = string.format("-%d", event.amount),
            glancing = event.glancing and true or false,
          }
        end
        if not entry.phase then
          if missed then
            entry.phase = "miss"
          elseif struck then
            entry.phase = "after"
          end
        end
      end
      s.queue[#s.queue + 1] = entry
    end
    if event.side == "player"
      and (event.type == "part_damage" or event.type == "core_damage"
        or event.type == "part_destroyed") then
      s.hurt_fight = true
    end
    if event.type == "fight_over" and ladder then
      over = true
      local zone, rung = ladder.zone_id, ladder.rung
      local won = event.result == "won"
      local after = {}
      if who then
        local ctx = { who = who, chapter = zone_chapter(s, zone) }
        ctx.moment = won and "they_lose" or "they_win"
        if won then
          -- The first win ever, or how it was won, comes before the usual word.
          ctx.beat = "first_win"
          if s.low_fight then
            ctx.situation = "comeback_win"
          elseif not s.hurt_fight then
            ctx.situation = "clean_win"
          end
        end
        add_talk(s, after, dialogue_pick(s.speech, ctx))
        -- Then what the beaten one knows of a lost thing.
        if won and HINTS then
          add_talk(s, after, dialogue_hint(s.speech, { who = who }))
        end
      else
        add_said(after, line_of(s, zone, rung, won and "beaten" or "wins"))
      end
      add_said(after, won and moment(s, zone, "after", rung) or nil)
      for _, said in ipairs(after) do
        s.queue[#s.queue + 1] = {
          line = said.line, who = said.who, lines = said.lines, event = event,
        }
      end
    end
  end
  -- A mid-fight remark, at most one in three turns.
  if not over and s.speech and ladder and #s.queue > 0 then
    -- The fight's remarks so far go with the run's told lines, so they save.
    local spent = s.said.remarks or {}
    local remark = dialogue_remark(s.speech, {
      spent = spent,
      who = who,
      chapter = zone_chapter(s, ladder.zone_id),
      situation = situations_of(s, turn.events),
      turn = s.run.turn_no,
    })
    if remark then s.said.remarks = spent end
    local last = s.queue[#s.queue]
    for _, page in ipairs(dialogue_pages(s.speech, remark)) do
      s.queue[#s.queue + 1] = {
        who = page.name, lines = page.lines, event = last.event, act = last.act,
        phase = last.phase == "impact" and "after" or last.phase,
      }
    end
  end
  s.prev_action = s.action.id
  s.at, s.shown = 1, before
  if #s.queue == 0 then
    settle(s)
  else
    s.mode = "events"
    show(s.shown, s.queue[1].event)
  end
end

local STEP = { focus_left = -1, focus_right = 1, focus_up = -1, focus_down = 1 }
local GRID = { focus_left = -1, focus_right = 1, focus_up = -2, focus_down = 2 }

-- `at` moved by an intent round a row of `count`.
local function turned(at, intent, count)
  return (at - 1 + STEP[intent]) % count + 1
end

-- A fresh run for New game: the clears, told lines and robot all start over.
local function start_game(s)
  s.cleared, s.said, s.last = {}, {}, {}
  new_robot(s)
end

-- Off the help pages: back where they were opened, or into the first run.
local function leave_howto(s)
  if s.back == "new_run" then
    start_game(s)
  else
    s.mode = s.back
  end
end

local function story_scene_at(page)
  for index, row in ipairs(STORY_STEPS) do
    if row.kind == "scene" and page >= row.first and page <= row.last then
      return index, row
    end
  end
  return nil, nil
end

local function story_next_scene(index)
  for at = index, #STORY_STEPS do
    if STORY_STEPS[at].kind == "scene" then return STORY_STEPS[at].first end
  end
  return STORY_PAGES
end

local function finish_story(s)
  if s.run and s.run.story then
    s.run.story.done = true
    s.run.story.page = STORY_PAGES
  end
  to_title(s)
end

local function begin_story_fight(s, foe_id, after_page)
  local before = s.run
  if not change(s, story_fight(s.run, foe_id)) then return end
  s.entry = before
  local story = s.run.story or {}
  s.run.story = story
  story.fight = foe_id
  story.after_page = after_page
  s.mode, s.cursor, s.queue = "menu", 1, {}
  s.names, s.offer, s.action, s.inspect, s.jobs = {}, nil, nil, nil, {}
  s.met_before = s.record.met[STORY_NAMES[foe_id]] == true
  s.hurt_fight, s.low_fight, s.prev_action = nil, nil, nil
  if s.speech then s.speech.remarked = -3 end
  s.said.remarks = nil
  note_fight(s)
  greet(s)
end

local function story_leave_scene(s, index)
  local next_row = STORY_STEPS[index + 1]
  if next_row == nil then
    finish_story(s)
  elseif next_row.kind == "scene" then
    s.page = next_row.first
    if s.run and s.run.story then s.run.story.page = s.page end
  else
    begin_story_fight(s, next_row.fight, story_next_scene(index + 1))
  end
end

function resume_story(s)
  local story = s.run.story
  s.page = story.page or 1
  s.queue, s.names = {}, {}
  if story.done then
    s.page, s.mode = STORY_PAGES, "story"
  elseif story.fight then
    if s.run.phase == "fight" then
      s.mode, s.cursor = "menu", 1
      s.hurt_fight = true
    elseif s.run.phase == "lost" then
      s.mode, s.cursor = "lost", 1
    else
      settle(s)
    end
  elseif s.run.phase == "fight" then
    s.mode, s.cursor = "menu", 1
    s.hurt_fight = true
  else
    s.mode, s.cursor = "story", 1
  end
end

local function start_story(s)
  s.cleared, s.said, s.last = {}, {}, {}
  s.flags, s.told = {}, 0
  s.run = story_run(new_seed())
  s.entry = nil
  s.queue, s.names, s.jobs = {}, {}, {}
  s.offer, s.action, s.inspect, s.refusal = nil, nil, nil, nil
  for slot, part in pairs(s.run.player.parts) do
    if slot ~= "right_arm" then
      s.record.discovered[part.id] = true
      s.record.collected[part.id] = true
    end
  end
  s.run.story.page = 1
  s.mode, s.page = "story", 1
end

local handlers = {}

-- A goes on a picture. START skips the rest of the scene. Past the last
-- picture is the title.
function handlers.story(s, intent)
  local index, row = story_scene_at(s.page)
  if row == nil then
    finish_story(s)
  elseif intent == "start" then
    story_leave_scene(s, index)
  elseif intent == "confirm" then
    if s.page < row.last then
      s.page = s.page + 1
      if s.run and s.run.story then s.run.story.page = s.page end
    else
      story_leave_scene(s, index)
    end
  end
end

-- The title's pages: PRESS START over the yard and its bots, then the menu.
-- START and A go on, B from the menu returns to the first page.
function handlers.title(s, intent)
  s.quit = nil
  if s.page == 1 then
    if intent == "confirm" or intent == "start" then
      s.page, s.cursor = 2, has_run_save(s) and 2 or 1
    end
    return
  end
  if intent == "focus_up" or intent == "focus_down" then
    local at = s.cursor
    repeat
      at = turned(at, intent, #TITLE_MENU)
    until not dimmed(s, at) or at == s.cursor
    s.cursor = at
  elseif intent == "confirm" or intent == "start" then
    s.note = nil
    if s.cursor == 1 then
      if has_run_save(s) then
        -- A saved run would be left behind; ask first.
        s.mode, s.cursor = "sure", 1
      else
        start_story(s)
      end
    elseif s.cursor == 2 and has_run_save(s) then
      resume(s)
    elseif s.cursor == 3 then
      s.mode, s.glevel, s.gcursor = "gallery", "list", 1
    elseif s.cursor == 4 then
      s.mode = "credits"
    elseif s.cursor == 5 then
      s.quit = true
    end
  elseif intent == "cancel" then
    to_title(s)
  end
end

-- "Start over?": No is highlighted first, so a slip keeps the saved run.
function handlers.sure(s, intent)
  if STEP[intent] then
    s.cursor = turned(s.cursor, intent, #SURE_MENU)
  elseif intent == "confirm" or intent == "start" then
    if s.cursor == 1 then
      to_title(s, 2)
    else
      start_story(s)
    end
  elseif intent == "cancel" then
    to_title(s, 2)
  end
end

local HOWTO = {
  { "How to win", "1. Break the foe's CHEST.", "2. That opens its CORE.", "3. Hit the CORE. You win!",
    marked = "chest" },
  { "Your turn", "Press A on Fight.", "Pick a move. Pick a part.", "Just A picks a good one.",
    marked = "head" },
  { "After a win", "Take a part from the foe.", "Fix or swap your parts.", "Lost? Pick Try again!" },
}

function handlers.howto(s, intent)
  if intent == "confirm" or intent == "focus_right" then
    if s.page < #HOWTO then
      s.page = s.page + 1
    elseif intent == "confirm" then
      leave_howto(s)
    end
  elseif intent == "focus_left" then
    s.page = math.max(1, s.page - 1)
  elseif intent == "cancel" then
    leave_howto(s)
  end
end

-- The family holding the gallery's page `at`: the families tile it in order.
local function family_at(s, at)
  for i, family in ipairs(s.families) do
    if at <= family.last then return i end
  end
  return #s.families
end

-- The three poses a model can be looked at in, by the sprite layout's names.
local GALLERY_POSES = { "idle", "beaten", "triumph" }
local GALLERY_POSE_WORD = { idle = "Standing", beaten = "Beaten", triumph = "Cheering" }

-- The model (family) the gallery is on: its parts in slot order, and the whole
-- figure: the first part listed for each slot.
local function model_of(s)
  local family = s.families[s.gmodel]
  local parts, whole, seen = {}, {}, {}
  for at = family.first, family.last do
    local part = s.gallery[at]
    parts[#parts + 1] = part
    if not seen[part.slot] then
      seen[part.slot] = true
      whole[#whole + 1] = part
    end
  end
  return family, parts, whole
end

-- Rows of the gallery's list: each model with how many of its whole figure's
-- parts have been found, then the story.
local function gallery_rows(s)
  local rows = {}
  for i, family in ipairs(s.families) do
    local first, whole, found, seen = family.first, 0, 0, {}
    for at = first, family.last do
      local part = s.gallery[at]
      if not seen[part.slot] then
        seen[part.slot] = true
        whole = whole + 1
        if s.record.discovered[part.id] == true then found = found + 1 end
      end
    end
    rows[i] = string.format("%s %d/%d", family.word, found, whole)
  end
  -- The story's beats join the list once one has been seen.
  local beats = #seen_beats(s)
  if beats > 0 then rows[#rows + 1] = string.format("Story beats %d", beats) end
  return rows
end

-- The gallery has two levels. The list picks a model; the model page steps
-- through the whole figure and then each part by name (up and down, or A) and
-- through the poses (left and right). B goes back a level, then to the title.
function handlers.gallery(s, intent)
  if s.glevel == "list" then
    local rows = #gallery_rows(s)
    if intent == "focus_up" or intent == "focus_down" then
      s.gcursor = turned(s.gcursor, intent, rows)
    elseif intent == "confirm" or intent == "start" then
      if s.gcursor > #s.families then
        s.glevel, s.bcursor = "beats", 1
      else
        s.glevel, s.gmodel, s.gitem, s.gpose = "model", s.gcursor, 0, 1
      end
    elseif intent == "cancel" then
      -- B returns to the menu page, on the Gallery row.
      to_title(s, 2)
      s.cursor = 3
    end
    return
  end
  if s.glevel == "beats" then
    local beats = seen_beats(s)
    if intent == "focus_up" or intent == "focus_down" then
      s.bcursor = turned(s.bcursor, intent, #beats)
    elseif intent == "confirm" or intent == "start" then
      s.glevel, s.bpage = "beat", beats[s.bcursor].first
    elseif intent == "cancel" then
      s.glevel, s.gcursor = "list", #s.families + 1
    end
    return
  end
  if s.glevel == "beat" then
    local row = seen_beats(s)[s.bcursor]
    if intent == "confirm" or intent == "start" or intent == "focus_right" then
      -- A reads on; past the last picture it is back to the beats.
      if s.bpage < row.last then
        s.bpage = s.bpage + 1
      elseif intent ~= "focus_right" then
        s.glevel = "beats"
      end
    elseif intent == "focus_left" then
      s.bpage = math.max(row.first, s.bpage - 1)
    elseif intent == "cancel" then
      s.glevel = "beats"
    end
    return
  end
  local _, parts = model_of(s)
  if intent == "focus_up" or intent == "focus_down" or intent == "confirm" then
    local step = intent == "focus_up" and "focus_up" or "focus_down"
    s.gitem = turned(s.gitem + 1, step, #parts + 1) - 1
  elseif intent == "focus_left" or intent == "focus_right" then
    s.gpose = turned(s.gpose, intent, #GALLERY_POSES)
  elseif intent == "cancel" then
    s.glevel, s.gcursor = "list", s.gmodel
  end
end

-- The credits page: A or B returns to the menu page, on the Credits row.
function handlers.credits(s, intent)
  if intent == "confirm" or intent == "cancel" then
    to_title(s, 2)
    s.cursor = 4
  end
end

function handlers.ladders(s, intent)
  -- The ladders and, after them, the help.
  local count = #s.zones + 1
  if GRID[intent] then
    local to = s.pick + GRID[intent]
    if to >= 1 and to <= count then s.pick, s.refusal = to, nil end
  elseif intent == "confirm" then
    local zone = s.zones[s.pick]
    if zone then
      s.entry = s.run
      climb(s, zone.id)
    else
      s.mode, s.page, s.back = "howto", 1, "ladders"
    end
  end
end

-- Assesses a few more fights, of the highlighted ladder first.
local function assess(s)
  local order = {}
  if s.zones[s.pick] then order[1] = s.zones[s.pick].id end
  for _, zone in ipairs(s.zones) do order[#order + 1] = zone.id end
  for _, id in ipairs(order) do
    local job = s.jobs[id]
    if job and not job.done then
      s.jobs[id] = assess_step(job, BATCH)
      return
    end
  end
end

local function assessing(s)
  for _, job in pairs(s.jobs) do
    if not job.done then return true end
  end
  return false
end

function handlers.menu(s, intent)
  if STEP[intent] then
    s.cursor = turned(s.cursor, intent, #MENU)
  elseif intent == "confirm" then
    if s.cursor == 3 then
      s.inspect = "player"
    elseif s.cursor == 4 then
      s.mode = "quit"
    else
      s.list = s.cursor == 1 and "moves" or "skills"
      s.mode, s.refusal = "list", nil
      s.chosen = best_action(s)
    end
  end
end

function handlers.quit(s, intent)
  if intent == "confirm" then
    keep(s)
    s.run = nil
    to_title(s, 2)
  elseif intent == "cancel" then
    s.mode, s.cursor = "menu", #MENU
  end
end

function handlers.list(s, intent)
  local offered = actions(s)
  if GRID[intent] then
    local to = s.chosen + GRID[intent]
    if offered[to] then s.chosen, s.refusal = to, nil end
  elseif intent == "cancel" then
    s.mode = "menu"
  elseif intent == "confirm" and offered[s.chosen] then
    local action = offered[s.chosen]
    if not action.usable then
      s.refusal = sentence(action.reason)
      return
    end
    s.action = action
    s.mode, s.refusal = "targets", nil
    s.aim = best_target(visible_targets(s, action.id))
  end
end

function handlers.targets(s, intent)
  local rows = visible_targets(s, s.action.id)
  if STEP[intent] then
    s.aim, s.refusal = turned(s.aim, intent, #rows), nil
  elseif intent == "cancel" then
    s.mode, s.refusal = "list", nil
  elseif intent == "confirm" then
    local row = rows[s.aim]
    if row.allowed then act(s, row.target) else s.refusal = sentence(row.reason) end
  end
end

-- The comparison card before a fight: Fight goes on to the menu, Inspect looks
-- at the rival at full size and B comes back here.
function handlers.card(s, intent)
  if STEP[intent] then
    s.cursor = turned(s.cursor, intent, #CARD_MENU)
  elseif intent == "confirm" then
    if s.cursor == 2 then
      s.inspect = "foe"
    else
      s.mode, s.cursor = "menu", 1
    end
  end
end

function handlers.talk(s, intent)
  -- The down arrow's way goes on to the next page, as A does.
  if intent == "confirm" or intent == "cancel" or intent == "focus_down" then
    s.at, s.told = s.at + 1, s.told + 1
    if s.at > #s.talk then
      -- The camp puts its cursor on the button that helps most.
      if s.after == "camp" then to_camp(s) else s.mode, s.cursor = s.after, 1 end
    end
  end
end

function handlers.events(s, intent)
  if intent == "confirm" or intent == "cancel" or intent == "focus_down" then
    s.at, s.told = s.at + 1, s.told + 1
    if s.at > #s.queue then
      settle(s)
    elseif s.queue[s.at].event ~= s.queue[s.at - 1].event then
      show(s.shown, s.queue[s.at].event)
    end
  end
end

-- The names of the moves one side's part in `slot` gives.
local function moves_of(s, side, slot)
  local names = {}
  for _, move in ipairs(list_moves(s.run, side)) do
    if move.source_slot == slot then names[#names + 1] = move.name end
  end
  return table.concat(names, ", ")
end

function handlers.salvage(s, intent)
  local slots = salvageable(s)
  if STEP[intent] then
    s.pick, s.refusal = turned(s.pick, intent, #slots), nil
  elseif intent == "confirm" then
    local slot = slots[s.pick]
    local id = status(s.run, "foe").parts[slot].id
    if not change(s, salvage(s.run, slot)) then return end
    -- The part, the last into the bag, remembers whose it was wherever it goes.
    local bag = s.run.bag.items
    bag[#bag].taken_from = foe_of(s)
    s.record.collected[id] = true
    s.record.discovered[id] = true
    for _, spare in ipairs(spares(s)) do
      if spare.id == id then s.offer = spare end
    end
    local mine = status(s.run, "player").parts[slot]
    local better = not s.offer.destroyed and (mine.destroyed or s.offer.health > mine.health)
    s.mode, s.choice = "equip", better and 1 or 2
  elseif intent == "cancel" then
    to_camp(s)
  end
end

-- What the beaten one says as you decide over its part — a parting word it
-- has for the choice just made — then the camp.
local function farewell(s, when, situation)
  local zone = s.run.ladder.zone_id
  local who = who_id(s, foe_of(s), zone)
  s.refusal = nil
  if who then
    local ctx = { who = who, chapter = zone_chapter(s, zone) }
    if situation then ctx.situation = when else ctx.moment = when end
    local talk = {}
    add_talk(s, talk, dialogue_pick(s.speech, ctx))
    if #talk > 0 then
      say(s, talk, "camp")
      return
    end
  end
  to_camp(s)
end

function handlers.equip(s, intent)
  if STEP[intent] then
    s.choice, s.refusal = 3 - s.choice, nil
  elseif intent == "confirm" then
    local took = s.choice == 1
    if took and not change(s, equip(s.run, s.offer.id)) then return end
    s.chose = took and "take" or "ask"
    farewell(s, took and "take_part" or "offer_part_back", not took)
  elseif intent == "cancel" then
    s.chose = "ask"
    farewell(s, "offer_part_back", true)
  end
end

-- What comes after the last fight of a ladder.
local function ladder_done(s)
  local after = cleared_count(s) == #s.zones and "champion" or "cleared"
  s.refusal = nil
  local zone = s.run.ladder.zone_id
  local talk = {}
  add_said(talk, moment(s, zone, "done"))
  local who = who_id(s, foe_of(s), zone)
  if who then
    local ctx = { who = who, chapter = zone_chapter(s, zone), beat = { "chapter_end", "choice" } }
    for _ = 1, 2 do
      local picked = dialogue_pick(s.speech, ctx)
      if picked == nil then break end
      add_talk(s, talk, picked, picked.when == "choice" and { reply = s.chose or "ask" } or nil)
    end
  end
  say(s, talk, after)
end

function handlers.camp(s, intent)
  if STEP[intent] then
    s.cursor, s.refusal = turned(s.cursor, intent, 3), nil
  elseif intent == "confirm" then
    local held = spares(s)
    if s.cursor == 1 then
      if s.run.ladder.final then ladder_done(s) else climb(s, s.run.ladder.zone_id) end
    elseif #held == 0 then
      s.refusal = "No spare parts yet."
      s.cursor = 1
    elseif s.cursor == 2 then
      if #hurt_slots(s) == 0 then
        s.refusal = "Nothing to fix."
        s.cursor = 1
      else
        s.mode, s.hurt, s.spend, s.refusal = "fix", 1, 1, nil
      end
    else
      s.mode, s.spare, s.refusal = "swap", wanted_swap(s, held) or #held, nil
    end
  end
end

function handlers.fix(s, intent)
  local hurt, held = hurt_slots(s), spares(s)
  if intent == "focus_left" or intent == "focus_right" then
    s.hurt, s.refusal = turned(s.hurt, intent, #hurt), nil
  elseif intent == "focus_up" or intent == "focus_down" then
    s.spend, s.refusal = turned(s.spend, intent, #held), nil
  elseif intent == "cancel" then
    to_camp(s)
  elseif intent == "confirm" then
    if change(s, repair(s.run, held[s.spend].id, hurt[s.hurt].slot)) then to_camp(s) end
  end
end

function handlers.swap(s, intent)
  local held = spares(s)
  if STEP[intent] then
    s.spare, s.refusal = turned(s.spare, intent, #held), nil
  elseif intent == "cancel" then
    to_camp(s)
  elseif intent == "confirm" then
    if change(s, equip(s.run, held[s.spare].id)) then to_camp(s) end
  end
end

function handlers.lost(s, intent)
  local story = s.run.story
  if story and story.fight then
    if intent == "confirm" then
      local foe, after = story.fight, story.after_page
      back_to_start(s)
      begin_story_fight(s, foe, after)
    end
    return
  end
  if STEP[intent] then
    s.cursor = turned(s.cursor, intent, #LOST_MENU)
  elseif intent == "confirm" then
    if s.cursor == 1 then
      local zone = s.run.ladder.zone_id
      back_to_start(s)
      climb(s, zone)
    elseif s.cursor == 2 then
      back_to_start(s)
      to_ladders(s)
    else
      new_robot(s)
    end
  end
end

function handlers.cleared(s, intent)
  if intent == "confirm" then to_ladders(s) end
end

function handlers.champion(s, intent)
  if intent == "confirm" then to_title(s) end
end

-- A reload in dev mode carries these over when `version` is unchanged; change it
-- when their meaning, or the shape of the rules' run, changes.
screen.version = 10

local KEPT = {
  "run", "entry", "cleared", "jobs", "mode", "cursor", "queue", "at", "list", "chosen", "action",
  "aim", "refusal", "offer", "pick", "choice", "hurt", "spend", "spare", "page", "back",
  "inspect", "names", "shown", "talk", "after", "said", "last", "crowd", "luck", "guided",
  "save", "broken", "newer", "note", "record", "record_newer",
  "chose", "met_before", "hurt_fight", "low_fight", "prev_action", "flags", "told",
}

function screen.restore(s, old)
  for _, key in ipairs(KEPT) do s[key] = old[key] end
  if s.speech then
    s.speech.heard = s.record.heard
    if old.speech then
      s.speech.draws, s.speech.remarked = old.speech.draws, old.speech.remarked
    end
  end
end

-- The parts book's list and families: the families in the order they first
-- come in the content, each holding its parts in the rules' slot order. The
-- same order every time, and nothing about a run goes into it.
local function gallery_of(data)
  local slots = {}
  for i, slot in ipairs(data.part_slots) do slots[slot] = i end
  local order, families = {}, {}
  for i, part in ipairs(data.parts or {}) do
    local name = part.pool or "scrap"
    local rows = families[name]
    if not rows then
      rows = {}
      families[name] = rows
      order[#order + 1] = name
    end
    rows[#rows + 1] = { part = part, at = i }
  end
  local list, groups = {}, {}
  for _, name in ipairs(order) do
    local rows = families[name]
    table.sort(rows, function(a, b)
      if slots[a.part.slot] ~= slots[b.part.slot] then
        return slots[a.part.slot] < slots[b.part.slot]
      end
      return a.at < b.at
    end)
    local group = { word = name:sub(1, 1):upper() .. name:sub(2), first = #list + 1 }
    for _, row in ipairs(rows) do list[#list + 1] = row.part end
    group.last = #list
    groups[#groups + 1] = group
  end
  return list, groups
end

function screen.new(data, ui, saved)
  local title = data.game.name
  if ui.regions and ui.regions.header then
    title = ui.regions.header.bindings.title
  end
  local skill_names = {}
  for _, skill in ipairs(data.skills or {}) do skill_names[skill.id] = skill.name end
  -- A robot to draw before a game is started.
  local demo = new_run(1)
  local gallery, groups = gallery_of(data)
  -- The whole parts list grouped by slot, for the crowd's bots.
  local by_slot = {}
  for _, part in ipairs(SCRAPYARD_CONTENT.parts) do
    local rows = by_slot[part.slot] or {}
    rows[#rows + 1] = part
    by_slot[part.slot] = rows
  end
  -- Every part the book knows, so a found id it does not know is not counted.
  local by_id = {}
  for _, part in ipairs(gallery) do by_id[part.id] = true end
  local s = {
    title = title,
    bv = battle_view_data(ui),
    flags = {},
    told = 0,
    slots = data.part_slots,
    skill_names = skill_names,
    gallery = gallery,
    families = groups,
    by_id = by_id,
    demo = demo,
    zones = list_zones(demo),
    cleared = {},
    said = {},
    last = {},
    jobs = {},
    queue = {},
    names = {},
    guided = false,
    by_slot = by_slot,
    -- The saved texts: `save` is what the host is asked to write, `broken` a
    -- kind too damaged to read (set aside as <kind>.save.bad), `newer` one
    -- too new to touch, `note` a line said once on the title.
    save = {},
    broken = {},
    newer = false,
    record = SAVING and SCRAPYARD_SAVE.new_record()
      or { discovered = {}, collected = {}, met = {}, cleared = {}, heard = {}, scrap = 0 },
    -- The crowd's own generator, seeded once from the game's seed: it never
    -- draws math.random, so the run's numbers stay where they were.
    luck = SEED % 2147483647,
  }
  if SAVING and type(saved) == "table" then
    if type(saved.run) == "string" then
      local ok, _, newer = SCRAPYARD_SAVE.unpack_run(saved.run)
      if ok then
        if playable(s, saved.run) then
          s.save.run = saved.run
        else
          s.broken.run = true
          s.note = "Saved game is broken."
        end
      elseif newer then
        s.newer = true
      else
        s.broken.run = true
        s.note = "Saved game is broken."
      end
    end
    if type(saved.record) == "string" then
      local ok, record, newer = SCRAPYARD_SAVE.unpack_record(saved.record)
      if ok then
        s.record = record
        s.save.record = saved.record
      elseif newer then
        -- A newer record is left untouched: its kind is never offered back.
        s.record_newer = true
      else
        s.broken.record = true
        s.note = s.note or "Saved game is broken."
      end
    end
    if s.save.record == nil and not s.record_newer then
      s.save.record = SCRAPYARD_SAVE.pack_record(s.record)
    end
  end
  -- The talk file, when the game loaded it. What was heard is the record's, so
  -- it is bound once the record has been read.
  if type(dialogue_new) == "function" and type(SCRAPYARD_DIALOGUE) == "table" then
    s.speech = dialogue_new({ heard = s.record.heard, seed = SEED % 2147483647 })
  end
  to_title(s)
  return s
end

-- The modes in which either robot can be looked at closely.
local LOOKABLE = {
  talk = true, card = true, menu = true, list = true, targets = true, events = true, salvage = true, equip = true,
  camp = true, fix = true, swap = true, lost = true, ladders = true,
}

-- `tick` is not a button: the host sends it while a view asks for it.
function screen.handle(s, intent)
  if intent == "tick" then
    if s.mode == "ladders" then assess(s) end
  elseif intent == "home" then
    -- The way out of a run: the menu page, the run forgotten.
    s.run = nil
    to_title(s, 2)
  elseif s.inspect then
    if intent == "tab_prev" or intent == "tab_next" or STEP[intent] then
      s.inspect = s.inspect == "player" and "foe" or "player"
    elseif intent == "select" or intent == "cancel" or intent == "confirm" then
      s.inspect = nil
    end
  elseif intent == "select" then
    if LOOKABLE[s.mode] then s.inspect = "player" end
  else
    handlers[s.mode](s, intent)
  end
  see_beat(s)
  keep(s)
end

-- The event being read, if any.
local function current(s)
  if s.mode == "events" then return s.queue[s.at].event end
  return nil
end

-- Which clip a side would play for the event being read, for the animation
-- tables to come.
local function clip(event, side)
  if not event then return nil end
  if event.type == "move" or event.type == "skill" then
    if event.side == side then return event.clip or "skill" end
  elseif event.type == "part_damage" or event.type == "core_damage" then
    if event.side == side then return "hit" end
  elseif event.type == "part_destroyed" and event.side == side then
    return "part_destroyed"
  elseif event.type == "fight_over" then
    return ((event.result == "won") == (side == "player")) and "victory" or "faint"
  end
  return nil
end

-- The modes in which the fight just fought is still on show.
local FOUGHT = { events = true, salvage = true, equip = true, lost = true, cleared = true, champion = true }

-- A side stands until the fight is over and its end has been read out.
local function pose(s, side)
  local fought = FOUGHT[s.mode] or (s.mode == "talk" and s.after ~= "menu")
  if not fought or s.run.phase == "fight" then return "idle" end
  local event = current(s)
  if event and event.type ~= "fight_over" then return "idle" end
  local won = (s.run.phase == "won") == (side == "player")
  return won and "triumph" or "beaten"
end

function picture(id)
  return id
end

-- A part the story says is not there is never shown: the right arm the run
-- starts without, until Clank's is taken. Its broken stand-in is a placeholder
-- the rules keep in the slot, not a part the robot wears — so nothing of it is
-- drawn, listed or counted while it is missing. Only this stand-in is hidden:
-- a part really broken in a fight still says so.
hidden_part = function(s, side, slot)
  local story = s.run and s.run.story
  return side == "player" and slot == "right_arm"
    and story ~= nil and story.right_arm_missing == true
end

-- One side's creature as a figure. The rival is the front art mirrored, so the
-- two face each other; a back view of yours would be asked for here.
local function figure(s, side, state, stance)
  local out = {
    parts = {}, names = {}, broken = {},
    pose = stance, view = "front", mirror = side == "foe",
  }
  for _, slot in ipairs(s.slots) do
    local part = state.parts[slot]
    if not hidden_part(s, side, slot) then
      out.parts[#out.parts + 1] = picture(part.id)
      out.names[#out.names + 1] = part.name
      if part.destroyed then out.broken[#out.broken + 1] = picture(part.id) end
    end
  end
  return out
end

local function share(health, most)
  if health <= 0 then return 0 end
  return math.max(1, health * 100 // most)
end

-- One side of the battle picture. `marked` is a slot, "core" or nil.
local function combatant(s, side, from)
  local state = from.state
  local pips = {}
  for _, slot in ipairs(s.slots) do
    if not hidden_part(s, side, slot) then
      local part = state.parts[slot]
      pips[#pips + 1] = {
        slot = slot, label = PIPS[slot],
        share = part.destroyed and 0 or share(part.health, part.max_health),
      }
    end
  end
  -- The host knows a part by the id of its picture.
  local marked = from.marked
  if marked and marked ~= "core" then marked = picture(state.parts[marked].id) end
  return {
    owner = from.owner,
    core = {
      text = string.format("%s %d/%d", state.exposed and "OPEN" or "CORE",
        state.core, state.core_max),
      -- What the header of a shot shows in the bar: no label, `OPEN 82` once open.
      short = from.shots and (state.exposed and string.format("OPEN %d", state.core)
        or string.format("%d/%d", state.core, state.core_max)) or nil,
      share = share(state.core, state.core_max),
      exposed = state.exposed and true or false,
    },
    figure = figure(s, side, state, from.stance),
    pips = pips,
    marked = marked,
    clip = from.clip,
  }
end

-- The status of a creature that is not in a fight.
local function status_of(creature)
  return status({ player = creature, foe = creature, turn_no = 0 }, "foe")
end

-- Who stands on a rung: the opponent's name and the rung.
local function rung_text(s, zone, rung, rungs)
  local who = roster(s, zone)[rung]
  if who then return string.format("%s %d/%d", who, rung, rungs) end
  return string.format("Fight %d of %d", rung, rungs)
end

local AHEAD = { camp = true, fix = true, swap = true }

-- Who stands on each side in this mode: its state, name, stance and clip.
local function sides(s)
  local mine = { owner = "YOU", stance = "idle" }
  local theirs = { stance = "idle" }
  if s.mode == "howto" then
    local zone = s.zones[1]
    mine.state = status(s.demo, "player")
    theirs.state, theirs.owner = status_of(rung_foe(s.demo, zone.id, 1)), "FOE"
    theirs.marked = HOWTO[s.page].marked
  elseif s.mode == "credits" then
    local zone = s.zones[1]
    mine.state = status(s.demo, "player")
    theirs.state, theirs.owner = status_of(rung_foe(s.demo, zone.id, 1)), "FOE"
  elseif s.mode == "ladders" then
    local zone = s.zones[s.pick] or s.zones[1]
    mine.state = status(s.run, "player")
    theirs.state = status_of(rung_foe(s.run, zone.id, zone.rungs))
    local boss = roster(s, zone.id)[zone.rungs]
    theirs.owner = boss and ("BOSS " .. boss) or (zone.name .. " boss")
  else
    mine.state, theirs.state = state_of(s, "player"), state_of(s, "foe")
    mine.stance, theirs.stance = pose(s, "player"), pose(s, "foe")
    mine.clip, theirs.clip = clip(current(s), "player"), clip(current(s), "foe")
    local ladder = s.run.ladder
    if ladder then
      theirs.owner = rung_text(s, ladder.zone_id, ladder.rung, ladder.rungs)
      if AHEAD[s.mode] and not ladder.final then
        theirs.state = status_of(rung_foe(s.run, ladder.zone_id, ladder.rung + 1))
        local ahead = roster(s, ladder.zone_id)[ladder.rung + 1]
        theirs.owner = ahead and ("Next: " .. ahead) or ""
        if not ahead or #theirs.owner > 19 then
          theirs.owner = rung_text(s, ladder.zone_id, ladder.rung + 1, ladder.rungs)
        end
        theirs.stance = "idle"
      end
    else
      local story = s.run.story
      if story and story.fight then
        theirs.owner = STORY_NAMES[story.fight]
      else
        error("fight without a ladder")
      end
    end
  end
  return mine, theirs
end

-- The page of the action list that holds the cursor.
local function grid(s)
  local offered = actions(s)
  local first = (s.chosen - 1) // PAGE * PAGE
  local cells = {}
  for i = first + 1, math.min(first + PAGE, #offered) do
    local action = offered[i]
    local note, detail = uses(action), nil
    if s.list == "skills" then
      detail = action.cost > 0 and ("Costs " .. action.cost .. " CORE") or "Skill"
    else
      detail = part_name(s, "player", action.source_slot)
      -- A long name takes the whole line, and its uses go under it.
      if #action.name > NARROW then
        note, detail = "", SHORT[action.source_slot] .. "  " .. note
      end
    end
    -- A move whose part is broken says so in place of everything else.
    if action.reason == "part destroyed" then
      note, detail = "", "BROKEN (" .. SHORT[action.source_slot] .. ")"
    end
    cells[#cells + 1] = {
      title = action.name,
      note = note,
      detail = detail,
      enabled = action.usable and true or false,
    }
  end
  local panel = { kind = "grid", cells = cells, focus = s.chosen - first }
  local pages = (#offered + PAGE - 1) // PAGE
  if pages > 1 then
    panel.page, panel.pages = first // PAGE + 1, pages
    panel.can_left, panel.can_right = panel.page > 1, panel.page < pages
  end
  return panel, offered
end

-- The arrows and the page count of a menu that shows there is more: `page` and
-- `pages` are the `1/2` count, `can_left`/`can_right` the arrows on the edges
-- of a sideways-paged view, `can_up`/`can_down` those of a list whose rows lie
-- that way. An arrow is lit only while pressing that way reaches more, so a
-- view of one page or a list of one row lights nothing.
local function lines(...)
  local items = {}
  for i = 1, select("#", ...) do
    local item = select(i, ...)
    if item then items[#items + 1] = item end
  end
  return { kind = "lines", items = items }
end

local function buttons(items, focus)
  return { kind = "buttons", items = items, focus = focus }
end

local function aiming(s)
  local rows = visible_targets(s, s.action.id)
  local row = rows[s.aim]
  local side = aimed_side(s, row)
  local state = status(s.run, side)
  local first, second, third
  if row.target == "self" then
    first = s.action.name .. " > yourself"
    local slot = s.action.source_slot
    second = slot == "core" and string.format("CORE %d/%d", state.core, state.core_max)
      or part_name(s, side, slot)
    third = "Press A to use it."
  else
    first = string.format("%s > %s %s", s.action.name,
      side == "player" and "your" or "foe", SHORT[row.target])
    if row.target == "core" then
      second = string.format("CORE %d/%d", state.core, state.core_max)
    else
      local part = state.parts[row.target]
      second = part.name .. " " .. health_of(part)
    end
    if side == "player" then
      third = row.allowed and string.format("Press A to heal %d.", row.heal) or nil
    elseif row.target == "core" then
      third = string.format("Hit %d%%  CORE %d", row.hit_chance, row.core_damage)
    else
      third = string.format("Hit %d%%  PART %d  CORE %d",
        row.hit_chance, row.part_damage, row.core_damage)
    end
  end
  -- Why a target cannot be hit is said once: under it, or as the message after
  -- it has been tried.
  if not row.allowed then
    third = s.refusal and "Pick another part." or sentence(row.reason)
  end
  local fourth = tags(state, side)
    or (side == "foe" and tags(status(s.run, "player"), "player") or nil)
  local panel = lines(first, second, third, fourth)
  panel.can_up, panel.can_down = #rows > 1, #rows > 1
  return s.refusal or "Pick a part. B: back", panel
end

local MESSAGES = {}

function MESSAGES.howto(s)
  local page = HOWTO[s.page]
  local last = s.page == #HOWTO and "A: done   B: back" or "A: next   B: back"
  local panel = lines(page[2], page[3], page[4], last)
  panel.page, panel.pages = s.page, #HOWTO
  panel.can_left, panel.can_right = s.page > 1, s.page < #HOWTO
  return page[1], panel
end

function MESSAGES.ladders(s)
  local cells, done, total = {}, 0, 0
  for _, zone in ipairs(s.zones) do
    local job = s.jobs[zone.id]
    local risk, chance = "...", ""
    if job then
      done, total = done + job.next - 1, total + job.fights
      if job.done then
        risk = RISK[job.result.label] or job.result.label
        chance = job.result.win_percent .. "%"
      end
    end
    if s.cleared[zone.id] then risk, chance = "DONE!", "" end
    cells[#cells + 1] = {
      title = zone.name,
      note = chance,
      detail = string.format("%d fights, %s", zone.rungs, risk),
      enabled = true,
    }
  end
  cells[#cells + 1] = { title = "How to play", note = "", detail = "Help", enabled = true }
  local zone = s.zones[s.pick]
  local message = "How to win the fights"
  if zone then
    local job = s.jobs[zone.id]
    if job and job.done then
      message = string.format("Boss: you win %d in 100. A: go", job.result.win_percent)
    elseif job then
      message = string.format("Checking boss... %d%%  A: go", done * 100 // total)
    else
      message = "Pick a ladder. A: go"
    end
  end
  return message, { kind = "grid", cells = cells, focus = s.pick }
end

function MESSAGES.menu(s)
  local message = "What will you do?"
  if status(s.run, "foe").exposed then message = "Foe CORE is open! Hit it!" end
  local left = fight_status(s.run).turns_left
  if left <= COUNTDOWN then
    message = string.format("%d turn%s left!", left, left == 1 and "" or "s")
  end
  return message, buttons(MENU, s.cursor)
end

-- The card's buttons; its numbers and plates are in `card_of`.
function MESSAGES.card(s)
  return "", buttons(CARD_MENU, s.cursor)
end

function MESSAGES.quit(s)
  return "Save and quit?", lines("A: yes   B: no")
end

function MESSAGES.list(s)
  local panel, offered = grid(s)
  if #offered == 0 then return "Nothing to use. B: back", panel end
  if s.refusal then return s.refusal, panel end
  local message = s.list == "skills" and "Pick a skill. B: back" or "Pick a move. B: back"
  if #offered > PAGE then
    local first = (s.chosen - 1) // PAGE * PAGE
    message = string.format("%s (%d-%d of %d)", message, first + 1,
      math.min(first + PAGE, #offered), #offered)
  end
  return message, panel
end

MESSAGES.targets = aiming

-- A line with a speaker is told in the big box, under the speaker's name box;
-- one without stays on the message line.
local function told(said, press)
  -- A page from the talk file: up to three lines, with the press kept under them.
  if said.lines then
    local page = said.lines
    return "", lines(page[1] or "", page[2] or "", page[3] or "", press), said.who
  end
  if said.who then return "", lines(said.line, "", press), said.who end
  return said.line, lines(press)
end

function MESSAGES.talk(s)
  local message, panel, who = told(s.talk[s.at], "Press A")
  -- The little down arrow where Press A is means a next page.
  panel.can_down = s.at < #s.talk
  return message, panel, who
end

local function queued(said, press)
  if said.lines then
    local page = said.lines
    return lines(press, page[1] or "", page[2] or "", page[3] or ""), said.who
  end
  if said.who then return lines(press, said.line), said.who end
  return lines(press, said.line), nil
end

function MESSAGES.events(s)
  local said = s.queue[s.at]
  local panel, who = queued(said, string.format("Press A  (%d of %d)", s.at, #s.queue))
  panel.can_down = s.at < #s.queue
  return "", panel, who
end

function MESSAGES.salvage(s)
  local slots = salvageable(s)
  local part = status(s.run, "foe").parts[slots[s.pick]]
  local panel = lines(
    "< " .. part.name .. " >",
    string.format("%s  %s", SHORT[slots[s.pick]], health_of(part)),
    "Moves: " .. moves_of(s, "foe", slots[s.pick]),
    "A: take it   B: no thanks")
  panel.can_up, panel.can_down = #slots > 1, #slots > 1
  return s.refusal or "YOU WIN! Take a part?", panel
end

function MESSAGES.equip(s)
  local offer = s.offer
  local mine = status(s.run, "player").parts[offer.slot]
  local cells = {
    { title = "Use new", note = "", detail = SHORT[offer.slot] .. "  " .. health_of(offer),
      enabled = true },
    { title = "Keep mine", note = "", detail = SHORT[offer.slot] .. "  " .. health_of(mine),
      enabled = true },
  }
  return s.refusal or ("New: " .. offer.name),
    { kind = "grid", cells = cells, focus = s.choice }
end

function MESSAGES.camp(s)
  local ladder = s.run.ladder
  local message = string.format("Fight %d of %d won!", ladder.rung, ladder.rungs)
  local go = ladder.final and "Done!" or "Go!"
  return s.refusal or message, buttons({ go, "Fix", "Swap" }, s.cursor)
end

function MESSAGES.fix(s)
  local hurt, held = hurt_slots(s), spares(s)
  local slot = hurt[s.hurt].slot
  local part = status(s.run, "player").parts[slot]
  local spare = held[s.spend]
  local tried = repair(s.run, spare.id, slot)
  local after = refusal_of(tried)
    or string.format("Health %d to %d", part.health, tried.events[1].health)
  local panel = lines(
    string.format("< %s %s >", SHORT[slot], part.name),
    after,
    "Uses up: " .. spare.name,
    "A: fix  B: back  Up/Down: spare")
  -- The hurt parts sit side to side, the spare parts up and down.
  panel.can_left, panel.can_right = #hurt > 1, #hurt > 1
  panel.can_up, panel.can_down = #held > 1, #held > 1
  return s.refusal or "Fix a part?", panel
end

function MESSAGES.swap(s)
  local held = spares(s)
  local spare = held[s.spare]
  local mine = status(s.run, "player").parts[spare.slot]
  local panel = lines(
    "< " .. spare.name .. " >",
    string.format("%s  new %s", SHORT[spare.slot], health_of(spare)),
    string.format("Yours: %s", health_of(mine)),
    "A: use it   B: back")
  panel.can_up, panel.can_down = #held > 1, #held > 1
  return s.refusal or "Use a spare part?", panel
end

function MESSAGES.lost(s)
  if s.run.story and s.run.story.fight then
    return "Good try! Try that fight again?", buttons(STORY_LOST_MENU, s.cursor)
  end
  local ladder = s.run.ladder
  return string.format("Good try! You got to fight %d.", ladder.rung),
    buttons(LOST_MENU, s.cursor)
end

function MESSAGES.cleared(s)
  return "LADDER DONE!", lines(
    "You beat " .. zone_name(s, s.run.ladder.zone_id) .. "!",
    string.format("Ladders done: %d of %d", cleared_count(s), #s.zones),
    "Press A")
end

function MESSAGES.champion(s)
  return "YOU DID IT!", lines(
    string.format("All %d ladders are done!", #s.zones),
    "You are the champion!",
    "Press A")
end

function MESSAGES.credits(s)
  return CREDITS[1], lines(CREDITS[2], CREDITS[3], CREDITS[4], CREDITS[5])
end

-- The slot each side shows as chosen, or "core": yours, then theirs.
local function marks(s)
  if s.mode == "targets" then
    local row = visible_targets(s, s.action.id)[s.aim]
    if row.target == "self" then return s.action.source_slot, nil end
    if aimed_side(s, row) == "player" then return row.target, nil end
    return nil, row.target
  elseif s.mode == "list" then
    local action = actions(s)[s.chosen]
    return action and action.source_slot, nil
  elseif s.mode == "salvage" then
    return nil, salvageable(s)[s.pick]
  elseif s.mode == "equip" then
    return s.offer.slot, nil
  elseif s.mode == "fix" then
    return hurt_slots(s)[s.hurt].slot, nil
  elseif s.mode == "swap" then
    return spares(s)[s.spare].slot, nil
  end
  local event = current(s)
  if not event then return nil, nil end
  local slot
  if event.type == "part_damage" or event.type == "part_destroyed"
    or event.type == "status_applied" then
    slot = event.slot
  elseif event.type == "core_damage" or event.type == "core_exposed" then
    slot = "core"
  end
  if event.side == "player" then return slot, nil end
  return nil, slot
end

local function inspect_view(s)
  local side = s.inspect
  local mine, theirs = sides(s)
  local from = side == "player" and mine or theirs
  local state = from.state
  local drawn = figure(s, side, state, from.stance)
  local at = 0
  for _, slot in ipairs(s.slots) do
    if not hidden_part(s, side, slot) then
      at = at + 1
      drawn.names[at] = drawn.names[at] .. " " .. health_of(state.parts[slot])
    end
  end
  local now = tags(state, side)
  return {
    title = from.owner,
    status = string.format("CORE %d/%d", state.core, state.core_max),
    footer = now or "Left/Right: swap sides  B: back",
    actions = {},
    focus = 0,
    figure = drawn,
  }
end

-- The title's pages over the yard's picture and crowd: PRESS START on the
-- first, the menu box on the second. No title bar, figure or footer is drawn.
local function title_view(s)
  local view = {
    title = s.title,
    status = "",
    footer = "",
    actions = {},
    focus = 0,
    backdrop = "title",
    crowd = s.crowd,
    start = true,
  }
  if s.page == 1 then
    view.prompt = TITLE_PROMPT
  else
    view.menu = { items = TITLE_MENU, focus = s.cursor, dim = dim_list(s) }
    view.quit = s.quit == true
    if s.note then
      view.prompt = s.note
    elseif s.newer then
      view.prompt = "This save is from a newer game."
    end
  end
  return view
end

-- "Start over?" over the yard's picture: the question under, No and Yes in
-- the box's rows.
local function sure_view(s)
  return {
    title = s.title,
    status = "",
    footer = "",
    actions = {},
    focus = 0,
    backdrop = "title",
    crowd = s.crowd,
    start = true,
    menu = { items = SURE_MENU, focus = s.cursor, dim = {} },
    prompt = "Start over?",
  }
end

-- The gallery's list: the models to look at, in the title's menu style.
local function gallery_list_view(s)
  return {
    title = s.title,
    status = "",
    footer = "",
    actions = {},
    focus = 0,
    backdrop = "title",
    crowd = s.crowd,
    start = true,
    menu = { items = gallery_rows(s), focus = s.gcursor, dim = {} },
    prompt = "Look at a model",
  }
end

-- The most beat titles the menu box shows at once.
local BEAT_ROWS = 5

-- The seen beats, a window of BEAT_ROWS around the cursor; the prompt says
-- which chapter the highlighted one is in.
local function beats_view(s)
  local beats = seen_beats(s)
  local first = math.max(1, math.min(s.bcursor - 2, #beats - BEAT_ROWS + 1))
  local items = {}
  for at = first, math.min(#beats, first + BEAT_ROWS - 1) do items[#items + 1] = beats[at].title end
  return {
    title = s.title,
    status = "",
    footer = "",
    actions = {},
    focus = 0,
    backdrop = "title",
    crowd = s.crowd,
    start = true,
    menu = {
      items = items, focus = s.bcursor - first + 1, dim = {},
      can_up = first > 1, can_down = first + BEAT_ROWS - 1 < #beats,
    },
    prompt = beats[s.bcursor].chapter,
  }
end

-- One picture of a seen beat, the way the story shows it.
local function beat_view(s)
  return {
    title = s.title,
    status = "",
    footer = "",
    actions = {},
    focus = 0,
    backdrop = string.format("story_%02d", s.bpage),
    start = true,
  }
end

-- One page of a model: the whole figure (item 0) or one part by name. A part
-- not found yet stands in as the slot's shadow, named ???; the whole figure
-- shows only what has been found.
local function gallery_view(s)
  if s.glevel == "list" then return gallery_list_view(s) end
  if s.glevel == "beats" then return beats_view(s) end
  if s.glevel == "beat" then return beat_view(s) end
  local family, parts, whole = model_of(s)
  local found = function(part) return s.record.discovered[part.id] == true end
  local seen = 0
  for id in pairs(s.record.discovered) do
    if s.by_id[id] then seen = seen + 1 end
  end
  local pose = GALLERY_POSES[s.gpose]
  local actions, shown, names, title
  if s.gitem == 0 then
    shown, names = {}, {}
    local count = 0
    for _, part in ipairs(whole) do
      if found(part) then
        count = count + 1
        shown[#shown + 1] = picture(part.id)
        names[#names + 1] = part.name
      end
    end
    title = family.word .. " whole"
    actions = {
      string.format("Found %d/%d", count, #whole),
      "Pose: " .. GALLERY_POSE_WORD[pose],
    }
  else
    local part = parts[s.gitem]
    title = family.word .. " " .. SHORT[part.slot]
    if found(part) then
      actions = {
        string.format("Health %d Power %d", part.health, part.power),
        string.format("Fast %d Aim %d", part.speed, part.accuracy),
      }
      shown, names = { picture(part.id) }, { part.name }
    else
      actions, shown, names = { "Not found yet." }, {}, { "???" }
    end
  end
  local view = {
    title = title,
    status = string.format("Found %d/%d", seen, #s.gallery),
    footer = "U/D: part  L/R: pose  B: back",
    actions = actions,
    focus = 0,
    figure = {
      parts = shown,
      names = names,
      pose = pose, view = "front", mirror = false, broken = {},
    },
  }
  view.can_left, view.can_right, view.can_up, view.can_down = true, true, true, true
  view.page, view.pages = s.gitem + 1, #parts + 1
  return view
end

-- One picture of the story over the whole screen. START is the story's own.
local function story_view(s)
  return {
    title = s.title,
    status = "",
    footer = "",
    actions = {},
    focus = 0,
    backdrop = string.format("story_%02d", s.page),
    start = true,
  }
end

-- The widest name on a card's plate at the host's double size.
local PLATE = 14
-- The least of a variant's name worth showing beside an owner.
local VARIANT_LEAST = 4

-- A plate's name: the owner, and the variant's name after it when there is
-- room. The variant is shortened first, then left out.
local function plate_name(owner, variant)
  if variant and variant ~= "" then
    local room = PLATE - #owner - 1
    if room >= VARIANT_LEAST then owner = owner .. " " .. variant:sub(1, room) end
  end
  return owner:sub(1, PLATE)
end

-- The share of the larger of two values, and who leads.
local function versus(mine, theirs)
  local most = math.max(mine, theirs)
  local lead = mine == theirs and "both" or (mine > theirs and "mine" or "theirs")
  local function part(value)
    if most <= 0 then return 0 end
    return value * 100 // most
  end
  return part(mine), part(theirs), lead
end

-- The comparison before a fight, every number from the rules' `fight_card`.
local function card_of(s, mine, theirs)
  local card = fight_card(s.run)
  local a, b = card.player, card.foe
  local rows = {}
  local function row(label, x, y)
    local mine_share, theirs_share, lead = versus(x, y)
    rows[#rows + 1] = {
      label = label, mine = tostring(x), theirs = tostring(y),
      mine_share = mine_share, theirs_share = theirs_share, lead = lead,
    }
  end
  row("CORE", a.core_max, b.core_max)
  row("BODY", a.body, b.body)
  row("TOP HIT", a.hardest.power, b.hardest.power)
  row("SPEED", a.speed, b.speed)
  row("AIM", a.aim, b.aim)
  return {
    title = s.bv.card_title,
    rows = rows,
    mine = { name = plate_name(mine.owner), line = a.hardest.name:upper():sub(1, PLATE) },
    theirs = {
      name = plate_name(theirs.owner, b.variant), line = b.hardest.name:upper():sub(1, PLATE),
    },
  }
end

-- The modes drawn as a shot of the battle art; the ladder list, the help and
-- the credits keep the full-size pictures.
local SHOTS = {
  card = true, menu = true, quit = true, list = true, targets = true, talk = true,
  events = true, salvage = true, equip = true, camp = true, fix = true, swap = true,
  lost = true, cleared = true, champion = true,
}

-- The stance a side rests in: braced while its guard is up.
local function resting(s, side)
  local brace = state_of(s, side).effects.brace
  if brace == true or (type(brace) == "number" and brace > 0) then
    return s.bv.stances.braced
  end
  return s.bv.stances.rest
end

local function ended(s, won, side)
  return (won == (side == "player")) and s.bv.stances.won or s.bv.stances.lost
end

-- The stance a side takes in a shot. While a turn is told, the acting side
-- keeps its move's stance, the defender of a miss ducks, the one struck is
-- struck in the impact frame and hurt for the rest of that attack.
local function stance_of(s, side)
  local stances = s.bv.stances
  if s.mode == "events" then
    local entry = s.queue[s.at]
    local event = entry.event
    if event.type == "fight_over" then return ended(s, event.result == "won", side) end
    local act = entry.act
    if act then
      if side == act.side then return act.stance end
      if entry.phase == "miss" then return stances.miss_defender end
      if entry.phase == "impact" then return stances.impact_defender end
      if entry.phase == "after" then return stances.hurt end
    end
  elseif s.mode == "lost" then
    return ended(s, false, side)
  elseif s.mode == "cleared" or s.mode == "champion" then
    return ended(s, true, side)
  end
  return resting(s, side)
end

-- The foreground figure: the last row whose flags are all set; its picture is
-- chosen by the count of messages shown, so it changes on a press only.
local function foreground_of(s)
  local pick
  for _, row in ipairs(s.bv.foreground.rows) do
    local met = true
    for _, flag in ipairs(row.requires) do
      if not s.flags[flag] then met = false end
    end
    if met then pick = row end
  end
  if not pick or #pick.frames == 0 then return nil end
  return pick.frames[(s.told % #pick.frames) + 1]
end

local function plain_view(s)
  if s.mode == "story" then return story_view(s) end
  if s.mode == "title" then return title_view(s) end
  if s.mode == "sure" then return sure_view(s) end
  if s.mode == "gallery" then return gallery_view(s) end
  if s.inspect then return inspect_view(s) end
  local message, panel, who = MESSAGES[s.mode](s)
  local mine, theirs = sides(s)
  if s.mode ~= "howto" and s.mode ~= "ladders" then
    mine.marked, theirs.marked = marks(s)
  end
  local shot, extra
  if SHOTS[s.mode] then
    mine.shots, theirs.shots = true, true
    mine.stance, theirs.stance = stance_of(s, "player"), stance_of(s, "foe")
    shot = "wide"
    extra = {}
    if s.mode == "card" then
      shot, extra.card = "card", card_of(s, mine, theirs)
    elseif s.mode == "events" and s.queue[s.at].impact then
      -- The press line moves up, so the words stay below it.
      shot, extra.impact = "impact", s.queue[s.at].impact
      mine.marked, theirs.marked = nil, nil
      local words = panel.items
      message, panel = words[1], lines(words[2])
      panel.can_down = s.queue[s.at + 1] ~= nil
    else
      extra.foreground = foreground_of(s)
    end
  end
  return {
    title = s.title,
    status = "",
    footer = "",
    actions = {},
    focus = 0,
    -- Asks the host to send `tick` while there are chances still to work out.
    tick = s.mode == "ladders" and assessing(s),
    battle = {
      mine = combatant(s, "player", mine),
      theirs = combatant(s, "foe", theirs),
      message = message,
      speaker = who,
      panel = panel,
      shot = shot,
      card = extra and extra.card,
      impact = extra and extra.impact,
      foreground = extra and extra.foreground,
    },
  }
end

function screen.view(s)
  local view = plain_view(s)
  view.skin = "pocket"
  -- The two title pages are the only place with no way home to offer.
  if s.mode ~= "title" then view.home = true end
  view.hold = HOLD[s.mode] == true and not s.inspect
  if SAVING then
    -- The saved texts: the host writes only the kinds that changed.
    view.save = s.save
    local bad = {}
    for kind in pairs(s.broken) do bad[#bad + 1] = kind end
    view.bad = bad
  end
  return view
end

return screen
