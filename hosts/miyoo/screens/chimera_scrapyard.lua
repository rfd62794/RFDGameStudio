-- Miyoo screen for Chimera Scrapyard: presentation only. It holds no rule: it
-- asks the game for what may be done and what happened, keeps the cursors and
-- writes the words.
--
-- The interface, from games/chimera_scrapyard/logic.lua:
--   new_run(seed) -> run
--   begin_fight(run), take_turn(run, action_id, target), salvage(run, slot),
--     equip(run, part_id) -> { state, events }; a refusal is the same state and
--     one `invalid` event with a `reason`
--   status(run, side) -> { core, core_max, exposed,
--     parts = { [slot] = { id, name, health, max_health, destroyed } },
--     effects = { lock, brace, evade, staggered, held = { slot } } }
--   fight_status(run) -> { phase, turns_left, salvageable = { slot }, wins }
--   list_moves(run, side), list_skills(run) -> rows { id, name, source_slot,
--     kind, uses_left, uses_max (below 0 is unlimited), usable, reason, cost }
--   list_targets(run, action_id) -> rows { target (a slot, "core" or "self"),
--     allowed, reason, hit_chance, glance_chance, part_damage, core_damage, heal }
-- Events: turn_start, move, skill, miss, part_damage, core_damage,
-- part_destroyed, core_exposed, status_applied, action_lost, fight_over.
-- Sides are "player" and "foe"; an event's `side` is the creature acting, or the
-- one it happens to.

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
local MENU = { "Fight", "Skill", "Inspect" }
local PAGE = 4
-- The widest line the host writes whole.
local WIDE = 39
-- The menu counts the turns down from here.
local COUNTDOWN = 10

-- What each lasting effect is called.
local TAGS = {
  { key = "brace", word = "braced" },
  { key = "lock", word = "locked" },
  { key = "evade", word = "evading" },
  { key = "staggered", word = "staggered" },
}

local function owner(s, side)
  if side == "player" then return "YOU" end
  return "RIVAL " .. s.rivals
end

-- A refusal's reason as a sentence.
local function sentence(reason)
  if not reason or reason == "" then return "Not possible." end
  return reason:sub(1, 1):upper() .. reason:sub(2) .. "."
end

-- The reason a call was refused, or nil if it was not.
local function refusal_of(result)
  local first = result.events[1]
  if first and first.type == "invalid" then return sentence(first.reason) end
  return nil
end

-- The one place a fight is set up: whatever chooses the next opponent goes here.
local function next_fight(s)
  local begun = begin_fight(s.run)
  local refused = refusal_of(begun)
  if refused then
    s.refusal = refused
    return
  end
  s.run = begun.state
  s.rivals = s.rivals + 1
  s.mode, s.cursor, s.queue = "menu", 1, {}
  s.names, s.refusal, s.offer, s.action = {}, nil, nil, nil
end

local function start_run(s)
  s.run = new_run(math.random(1, 1000000000))
  s.rivals = 0
  next_fight(s)
end

function screen.new(data, ui)
  local title = data.game.name
  if ui.regions and ui.regions.header then
    title = ui.regions.header.bindings.title
  end
  local skill_names = {}
  for _, skill in ipairs(data.skills or {}) do skill_names[skill.id] = skill.name end
  local s = {
    title = title,
    slots = data.part_slots,
    skill_names = skill_names,
    inspect = nil,
  }
  start_run(s)
  return s
end

-- The actions on offer in the list that is open.
local function actions(s)
  if s.list == "skills" then return list_skills(s.run) end
  return list_moves(s.run, "player")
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
  if state.exposed then found[#found + 1] = "exposed" end
  for _, tag in ipairs(TAGS) do
    local value = state.effects[tag.key]
    if value == true or (type(value) == "number" and value > 0) then
      found[#found + 1] = tag.word
    end
  end
  for _, slot in ipairs(state.effects.held) do
    found[#found + 1] = "held " .. PIPS[slot]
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

-- "You brace" or "Foe braces".
local function acts(side, yours, theirs)
  if side == "player" then return "You " .. yours end
  return "Foe " .. theirs
end

local STATUS_WORDS = {
  lock = function(e) return acts(e.side, "take", "takes") .. " aim: +" .. e.amount .. "." end,
  brace = function(e) return acts(e.side, "brace", "braces") .. ": damage -" .. e.amount .. "%." end,
  evade = function(e) return acts(e.side, "dodge", "dodges") .. " better: +" .. e.amount .. "." end,
  repair = function(e)
    return string.format("%s %s repairs %d.", whose(e.side), SHORT[e.slot], e.amount)
  end,
  restore = function(e) return string.format("%s core restores %d.", whose(e.side), e.amount) end,
  held = function(e) return string.format("%s %s is held!", whose(e.side), SHORT[e.slot]) end,
  staggered = function(e) return acts(e.side, "are", "is") .. " staggered!" end,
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
      e.glancing and " (glancing)" or "")
  end,
  core_damage = function(_, e)
    if e.source == "skill_cost" then
      return string.format("%s %d core.", acts(e.side, "pay", "pays"), e.amount)
    elseif e.source == "recoil" then
      return string.format("Recoil: %s core takes %d.", e.side == "player" and "your" or "foe", e.amount)
    end
    return string.format("%s core takes %d.", whose(e.side), e.amount)
  end,
  part_destroyed = function(_, e)
    return string.format("%s %s is destroyed!", whose(e.side), SHORT[e.slot])
  end,
  core_exposed = function(_, e) return string.format("%s core is exposed!", whose(e.side)) end,
  status_applied = function(_, e)
    local words = STATUS_WORDS[e.status]
    if words then return words(e) end
    return string.format("%s: %s.", whose(e.side), e.status)
  end,
  action_lost = function(s, e)
    local line = string.format("%s %s fails: %s.", whose(e.side), name_of(s, e), e.reason)
    if #line <= WIDE then return line end
    return string.format("%s %s fails.", whose(e.side), name_of(s, e))
  end,
  fight_over = function(_, e)
    local line = e.result == "won" and "YOU WIN." or "YOU LOSE."
    if e.reason == "turn_limit" then return "Turn limit reached: " .. line end
    return line
  end,
}

local function salvageable(s)
  return fight_status(s.run).salvageable
end

-- Where the screen goes once the last event has been read.
local function settle(s)
  s.refusal = nil
  if s.run.phase == "won" then
    s.pick = 1
    s.mode = #salvageable(s) > 0 and "salvage" or "won"
  elseif s.run.phase == "lost" then
    s.mode = "lost"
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

local function act(s, target)
  remember_names(s)
  local before = { player = status(s.run, "player"), foe = status(s.run, "foe") }
  local turn = take_turn(s.run, s.action.id, target)
  s.refusal = refusal_of(turn)
  if s.refusal then return end
  s.run = turn.state
  s.queue = {}
  local function tell(line, event)
    s.queue[#s.queue + 1] = { line = line, event = event }
  end
  for _, event in ipairs(turn.events) do
    local words = WORDS[event.type]
    if words then tell(words(s, event), event) end
    for _, id in ipairs(event.type == "fight_over" and event.unlocked or {}) do
      tell("Skill unlocked: " .. (s.skill_names[id] or id) .. ".", event)
    end
  end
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

local handlers = {}

function handlers.menu(s, intent)
  if STEP[intent] then
    s.cursor = (s.cursor - 1 + STEP[intent]) % #MENU + 1
  elseif intent == "confirm" then
    if s.cursor == 3 then
      s.inspect = "player"
    else
      s.list = s.cursor == 1 and "moves" or "skills"
      s.mode, s.chosen, s.refusal = "list", 1, nil
    end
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
    -- The cursor starts on the first target the rules allow.
    s.mode, s.aim, s.refusal = "targets", 1, nil
    for i, row in ipairs(list_targets(s.run, action.id)) do
      if row.allowed then
        s.aim = i
        break
      end
    end
  end
end

function handlers.targets(s, intent)
  local rows = list_targets(s.run, s.action.id)
  if STEP[intent] then
    s.aim, s.refusal = (s.aim - 1 + STEP[intent]) % #rows + 1, nil
  elseif intent == "cancel" then
    s.mode, s.refusal = "list", nil
  elseif intent == "confirm" then
    local row = rows[s.aim]
    if row.allowed then act(s, row.target) else s.refusal = sentence(row.reason) end
  end
end

function handlers.events(s, intent)
  if intent == "confirm" or intent == "cancel" then
    s.at = s.at + 1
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
  local step = STEP[intent]
  if step then
    s.pick, s.refusal = (s.pick - 1 + step) % #slots + 1, nil
  elseif intent == "confirm" then
    local slot = slots[s.pick]
    local part = status(s.run, "foe").parts[slot]
    local moves = moves_of(s, "foe", slot)
    local taken = salvage(s.run, slot)
    s.refusal = refusal_of(taken)
    if s.refusal then return end
    s.run = taken.state
    s.offer = {
      id = part.id, name = part.name, slot = slot,
      health = health_of(part), moves = moves,
    }
    s.mode = "equip"
  elseif intent == "cancel" then
    next_fight(s)
  end
end

function handlers.equip(s, intent)
  if intent == "confirm" then
    local fitted = equip(s.run, s.offer.id)
    s.refusal = refusal_of(fitted)
    if s.refusal then return end
    s.run = fitted.state
    next_fight(s)
  elseif intent == "cancel" then
    next_fight(s)
  end
end

function handlers.won(s, intent)
  if intent == "confirm" then next_fight(s) end
end

function handlers.lost(s, intent)
  if intent == "confirm" then start_run(s) end
end

-- A reload in dev mode carries these over when `version` is unchanged; change it
-- when their meaning, or the shape of the rules' run, changes.
screen.version = 3

local KEPT = {
  "run", "rivals", "mode", "cursor", "queue", "at", "list", "chosen", "action",
  "aim", "refusal", "offer", "pick", "inspect", "names", "shown",
}

function screen.restore(s, old)
  for _, key in ipairs(KEPT) do s[key] = old[key] end
end

function screen.handle(s, intent)
  if s.inspect then
    if intent == "tab_prev" or intent == "tab_next" or STEP[intent] then
      s.inspect = s.inspect == "player" and "foe" or "player"
    elseif intent == "select" or intent == "cancel" then
      s.inspect = nil
    end
  elseif intent == "select" then
    s.inspect = "player"
  else
    handlers[s.mode](s, intent)
  end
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

-- A side stands until the fight is over and its end has been read out.
local function pose(s, side)
  local event = current(s)
  if s.run.phase == "fight" then return "idle" end
  if event and event.type ~= "fight_over" then return "idle" end
  local won = (s.run.phase == "won") == (side == "player")
  return won and "triumph" or "beaten"
end

-- One side's creature as a figure. The rival is the front art mirrored, so the
-- two face each other; a back view of yours would be asked for here.
local function figure(s, side, state)
  local out = {
    parts = {}, names = {}, broken = {},
    pose = pose(s, side), view = "front", mirror = side == "foe",
  }
  for _, slot in ipairs(s.slots) do
    local part = state.parts[slot]
    out.parts[#out.parts + 1] = part.id
    out.names[#out.names + 1] = part.name
    if part.destroyed then out.broken[#out.broken + 1] = part.id end
  end
  return out
end

local function share(health, most)
  if health <= 0 then return 0 end
  return math.max(1, health * 100 // most)
end

-- `marked` is a slot, "core" or nil.
local function combatant(s, side, marked)
  local state = state_of(s, side)
  local pips = {}
  for _, slot in ipairs(s.slots) do
    local part = state.parts[slot]
    pips[#pips + 1] = {
      slot = slot, label = PIPS[slot],
      share = part.destroyed and 0 or share(part.health, part.max_health),
    }
  end
  -- The host knows a part by its id.
  if marked and marked ~= "core" then marked = state.parts[marked].id end
  return {
    owner = owner(s, side),
    core = {
      text = string.format("%s %d/%d", state.exposed and "EXPOSED" or "CORE",
        state.core, state.core_max),
      share = share(state.core, state.core_max),
      exposed = state.exposed and true or false,
    },
    figure = figure(s, side, state),
    pips = pips,
    marked = marked,
    clip = clip(current(s), side),
  }
end

-- The page of the action list that holds the cursor.
local function grid(s)
  local offered = actions(s)
  local first = (s.chosen - 1) // PAGE * PAGE
  local cells = {}
  for i = first + 1, math.min(first + PAGE, #offered) do
    local action = offered[i]
    local detail
    if s.list == "skills" then
      detail = action.cost > 0 and ("Skill, " .. action.cost .. " core") or "Skill"
    else
      detail = part_name(s, "player", action.source_slot)
    end
    cells[#cells + 1] = {
      title = action.name,
      note = uses(action),
      detail = detail,
      enabled = action.usable and true or false,
    }
  end
  return { kind = "grid", cells = cells, focus = s.chosen - first }, offered
end

local function lines(...)
  local items = {}
  for i = 1, select("#", ...) do
    local item = select(i, ...)
    if item then items[#items + 1] = item end
  end
  return { kind = "lines", items = items }
end

local function aiming(s)
  local row = list_targets(s.run, s.action.id)[s.aim]
  local side = aimed_side(s, row)
  local state = status(s.run, side)
  local first, second, third
  if row.target == "self" then
    first = s.action.name .. " > yourself"
    local slot = s.action.source_slot
    second = slot == "core" and string.format("Core %d/%d", state.core, state.core_max)
      or part_name(s, side, slot)
    third = "A: use it"
  else
    first = string.format("%s > %s %s", s.action.name,
      side == "player" and "your" or "foe", SHORT[row.target])
    if row.target == "core" then
      second = string.format("Core %d/%d", state.core, state.core_max)
    else
      local part = state.parts[row.target]
      second = part.name .. " " .. health_of(part)
    end
    if side == "player" then
      third = row.allowed and string.format("A: heals %d", row.heal) or nil
    elseif row.target == "core" then
      third = string.format("HIT %d%% GLANCE %d%%  CORE %d",
        row.hit_chance, row.glance_chance, row.core_damage)
    else
      third = string.format("HIT %d%% GLANCE %d%%  PART %d  CORE %d",
        row.hit_chance, row.glance_chance, row.part_damage, row.core_damage)
    end
  end
  if not row.allowed then third = sentence(row.reason) end
  local fourth = tags(state, side)
    or (side == "foe" and tags(status(s.run, "player"), "player") or nil)
  return s.refusal or "Choose a target. B: back", lines(first, second, third, fourth)
end

local MESSAGES = {}

function MESSAGES.menu(s)
  local message = "What will you do?"
  local left = fight_status(s.run).turns_left
  if left <= COUNTDOWN then
    message = string.format("%s (%d turn%s left)", message, left, left == 1 and "" or "s")
  end
  return message, { kind = "buttons", items = MENU, focus = s.cursor }
end

function MESSAGES.list(s)
  local panel, offered = grid(s)
  if #offered == 0 then return "Nothing to use. B: back", panel end
  if s.refusal then return s.refusal, panel end
  local message = s.list == "skills" and "Choose a skill. B: back" or "Choose a move. B: back"
  if #offered > PAGE then
    local first = (s.chosen - 1) // PAGE * PAGE
    message = string.format("%s (%d-%d of %d)", message, first + 1,
      math.min(first + PAGE, #offered), #offered)
  end
  return message, panel
end

MESSAGES.targets = aiming

function MESSAGES.events(s)
  return s.queue[s.at].line, lines(string.format("A: next  (%d of %d)", s.at, #s.queue))
end

function MESSAGES.salvage(s)
  local slot = salvageable(s)[s.pick]
  local part = status(s.run, "foe").parts[slot]
  return s.refusal or "YOU WIN. Take a part?", lines(
    "< " .. part.name .. " >",
    string.format("%s  %s", SHORT[slot], health_of(part)),
    "Moves: " .. moves_of(s, "foe", slot),
    "A: take   B: skip")
end

function MESSAGES.equip(s)
  local offer = s.offer
  local fitted = status(s.run, "player").parts[offer.slot]
  return s.refusal or ("Fit the " .. offer.name .. "?"), lines(
    string.format("NEW %s %s", offer.name, offer.health),
    string.format("NOW %s %s", fitted.name, health_of(fitted)),
    "New moves: " .. offer.moves,
    "A: fit it   B: keep yours")
end

function MESSAGES.won()
  return "YOU WIN.", lines("A: next fight")
end

function MESSAGES.lost(s)
  return "YOU LOSE.", lines("Rivals beaten: " .. fight_status(s.run).wins, "A: new run")
end

-- The slot each side shows as chosen, or "core": yours, then theirs.
local function marks(s)
  if s.mode == "targets" then
    local row = list_targets(s.run, s.action.id)[s.aim]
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
  local state = state_of(s, side)
  local drawn = figure(s, side, state)
  for i, slot in ipairs(s.slots) do
    drawn.names[i] = drawn.names[i] .. " " .. health_of(state.parts[slot])
  end
  local now = tags(state, side)
  return {
    title = owner(s, side),
    status = string.format("CORE %d/%d", state.core, state.core_max),
    footer = now or "L/R: yours or theirs  B: back",
    actions = {},
    focus = 0,
    figure = drawn,
  }
end

function screen.view(s)
  if s.inspect then return inspect_view(s) end
  local message, panel = MESSAGES[s.mode](s)
  local mine, theirs = marks(s)
  return {
    title = s.title,
    status = "",
    footer = "",
    actions = {},
    focus = 0,
    battle = {
      mine = combatant(s, "player", mine),
      theirs = combatant(s, "foe", theirs),
      message = message,
      panel = panel,
    },
  }
end

return screen
