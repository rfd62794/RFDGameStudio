-- Miyoo screen for Chimera Scrapyard: presentation only. It holds no rule: it
-- asks the game for what may be done and what happened, keeps the cursors and
-- writes the words.
--
-- The interface it is written against is the one in the battle moves directive:
--   new_run, begin_fight, status, list_moves, list_skills, list_targets,
--   take_turn (events), salvage, equip.
-- Where the directive names no field, this screen assumes:
--   state.player.parts[slot] and state.foe.parts[slot] hold `id` and `name`;
--   state.phase is "fight", "won" or "lost";
--   sides are "player" and "foe";
--   status(state, side) -> { core_health, core_max, exposed,
--                            parts = { [slot] = { health, max_health, destroyed } } };
--   a move or skill without uses_max (or with 0) is unlimited;
--   in damage, destroyed, exposed and status events `side` is the creature it
--   happens to, and in `move` and `skill` events the one acting;
--   a skill's targets, and a guard move's, are the user's own parts.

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

local function owner(s, side)
  if side == "player" then return "YOU" end
  return "RIVAL " .. s.rivals
end

local function creature(s, side)
  if side == "player" then return s.run.player end
  return s.run.foe
end

local function next_fight(s)
  s.run = begin_fight(s.run)
  s.rivals = s.rivals + 1
  s.mode, s.cursor, s.queue = "menu", 1, {}
  s.names = {}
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
  local s = {
    title = title,
    slots = data.part_slots,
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
  if not action.uses_max or action.uses_max == 0 then return "" end
  return string.format("%d/%d", action.uses_left, action.uses_max)
end

-- The side whose parts the chosen action is aimed at.
local function aimed_side(s)
  if s.list == "skills" or s.action.kind == "guard" then return "player" end
  return "foe"
end

local function part_name(s, side, slot)
  if slot == "core" then return "Core" end
  local part = slot and creature(s, side).parts[slot]
  return part and part.name or ""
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

local function who(side)
  return side == "player" and "Your" or "Foe"
end

-- One line for an event, or nil for one with nothing to say.
local function told(s, event)
  local name = event.id and (s.names[(event.side or "") .. event.id] or event.id)
  local where = SHORT[event.slot or event.target or ""] or ""
  if event.type == "move" then
    return string.format("%s: %s!", who(event.side) == "Your" and "You" or "Foe", name)
  elseif event.type == "skill" then
    return string.format("%s use %s.", event.side == "foe" and "Foe" or "You", name or "a skill")
  elseif event.type == "miss" then
    return "It missed."
  elseif event.type == "part_damage" then
    return string.format("%s %s takes %d.", who(event.side), where, event.damage)
  elseif event.type == "core_damage" then
    return string.format("%s core takes %d.", who(event.side), event.damage)
  elseif event.type == "part_destroyed" then
    return string.format("%s %s is destroyed!", who(event.side), where)
  elseif event.type == "core_exposed" then
    return string.format("%s core is exposed!", who(event.side))
  elseif event.type == "status_applied" then
    return string.format("%s: %s.", who(event.side), event.status or "a new state")
  elseif event.type == "fight_over" then
    return event.result == "won" and "YOU WIN." or "YOU LOSE."
  end
  return nil
end

local function can_take(s, slot)
  return salvage(s.run, slot) ~= s.run
end

local function first_takable(s, from, step)
  local i = from
  for _ = 1, #s.slots do
    if can_take(s, s.slots[i]) then return i end
    i = (i - 1 + step) % #s.slots + 1
  end
  return nil
end

-- Where the screen goes once the last event has been read.
local function settle(s)
  if s.run.phase == "won" then
    s.pick = first_takable(s, 1, 1)
    s.mode = s.pick and "salvage" or "won"
  elseif s.run.phase == "lost" then
    s.mode = "lost"
  else
    s.mode, s.cursor = "menu", 1
  end
end

local function act(s, target)
  remember_names(s)
  local turn = take_turn(s.run, s.action.id, target)
  s.run = turn.state
  s.queue = {}
  for _, event in ipairs(turn.events) do
    local line = told(s, event)
    if line then s.queue[#s.queue + 1] = { line = line, event = event } end
  end
  s.at = 1
  if #s.queue == 0 then settle(s) else s.mode = "events" end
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
      s.refusal = action.reason
      return
    end
    s.action = action
    local targets = list_targets(s.run, action.id)
    if #targets == 0 then
      act(s, nil)
      return
    end
    -- The cursor starts on the first target the rules allow.
    s.mode, s.aim, s.refusal = "targets", 1, nil
    for i, target in ipairs(targets) do
      if target.allowed then
        s.aim = i
        break
      end
    end
  end
end

function handlers.targets(s, intent)
  local targets = list_targets(s.run, s.action.id)
  if STEP[intent] then
    s.aim, s.refusal = (s.aim - 1 + STEP[intent]) % #targets + 1, nil
  elseif intent == "cancel" then
    s.mode = "list"
  elseif intent == "confirm" then
    local target = targets[s.aim]
    if target.allowed then act(s, target.target) else s.refusal = target.reason end
  end
end

function handlers.events(s, intent)
  if intent == "confirm" or intent == "cancel" then
    s.at = s.at + 1
    if s.at > #s.queue then settle(s) end
  end
end

function handlers.salvage(s, intent)
  local step = STEP[intent]
  if step then
    local from = (s.pick - 1 + step) % #s.slots + 1
    s.pick = first_takable(s, from, step) or s.pick
  elseif intent == "confirm" then
    local taken = s.run.foe.parts[s.slots[s.pick]]
    s.run = salvage(s.run, s.slots[s.pick])
    s.offer = { id = taken.id, name = taken.name }
    s.mode = "equip"
  elseif intent == "cancel" then
    next_fight(s)
  end
end

function handlers.equip(s, intent)
  if intent == "confirm" then
    s.run = equip(s.run, s.offer.id)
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
screen.version = 1

local KEPT = {
  "run", "rivals", "mode", "cursor", "queue", "at", "list", "chosen", "action",
  "aim", "refusal", "offer", "pick", "inspect", "names",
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
    local part = creature(s, side).parts[slot]
    out.parts[#out.parts + 1] = part.id
    out.names[#out.names + 1] = part.name
    if state.parts[slot].destroyed then out.broken[#out.broken + 1] = part.id end
  end
  return out
end

local function share(health, most)
  if health <= 0 then return 0 end
  return math.max(1, health * 100 // most)
end

local function combatant(s, side, marked)
  local state = status(s.run, side)
  local pips = {}
  for _, slot in ipairs(s.slots) do
    local part = state.parts[slot]
    pips[#pips + 1] = {
      slot = slot, label = PIPS[slot],
      share = part.destroyed and 0 or share(part.health, part.max_health),
    }
  end
  return {
    owner = owner(s, side),
    core = {
      text = string.format("%s %d/%d", state.exposed and "EXPOSED" or "CORE",
        state.core_health, state.core_max),
      share = share(state.core_health, state.core_max),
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
    cells[#cells + 1] = {
      title = action.name,
      note = uses(action),
      detail = action.source_slot and part_name(s, "player", action.source_slot)
        or (s.list == "skills" and "Skill" or "Core"),
      enabled = action.usable and true or false,
    }
  end
  return { kind = "grid", cells = cells, focus = s.chosen - first }, offered
end

local function message_and_panel(s)
  if s.mode == "menu" then
    return "What will you do?", { kind = "buttons", items = MENU, focus = s.cursor }
  elseif s.mode == "list" then
    local panel, offered = grid(s)
    if #offered == 0 then return "Nothing to use. B: back", panel end
    local message = s.refusal
      or (s.list == "skills" and "Choose a skill. B: back" or "Choose a move. B: back")
    if #offered > PAGE then
      message = s.refusal or string.format("%s (%d-%d of %d)", message,
        (s.chosen - 1) // PAGE * PAGE + 1,
        math.min((s.chosen - 1) // PAGE * PAGE + PAGE, #offered), #offered)
    end
    return message, panel
  elseif s.mode == "targets" then
    local target = list_targets(s.run, s.action.id)[s.aim]
    local side = aimed_side(s)
    local lines = {
      string.format("%s > %s %s", s.action.name, who(side) == "Your" and "your" or "foe",
        SHORT[target.target]),
      part_name(s, side, target.target),
    }
    if not target.allowed then
      lines[#lines + 1] = target.reason or "Not possible."
    elseif side == "player" then
      lines[#lines + 1] = "A: use it here"
    else
      lines[#lines + 1] = string.format("HIT %d%%  PART %d  CORE %d",
        target.hit_chance, target.part_damage, target.core_damage)
    end
    if status(s.run, side).exposed then lines[#lines + 1] = "Core exposed!" end
    return s.refusal or "Choose a target. B: back", { kind = "lines", items = lines }
  elseif s.mode == "events" then
    return s.queue[s.at].line, {
      kind = "lines", items = { string.format("A: next  (%d of %d)", s.at, #s.queue) },
    }
  elseif s.mode == "salvage" then
    local part = s.run.foe.parts[s.slots[s.pick]]
    return "YOU WIN. Take a part?", {
      kind = "lines",
      items = { "< " .. part.name .. " >", "A: take   B: skip" },
    }
  elseif s.mode == "equip" then
    return "Fit the " .. s.offer.name .. "?", { kind = "lines", items = { "A: fit it   B: keep yours" } }
  elseif s.mode == "won" then
    return "YOU WIN.", { kind = "lines", items = { "A: next fight" } }
  end
  return "YOU LOSE.", { kind = "lines", items = { "A: new run" } }
end

-- The part each side shows as chosen, or "core".
local function marks(s)
  if s.mode == "targets" then
    local target = list_targets(s.run, s.action.id)[s.aim].target
    if aimed_side(s) == "player" then return target, nil end
    return nil, target
  elseif s.mode == "list" then
    local action = actions(s)[s.chosen]
    return action and action.source_slot, nil
  elseif s.mode == "salvage" then
    return nil, s.slots[s.pick]
  end
  local event = current(s)
  if event and (event.type == "part_damage" or event.type == "part_destroyed") then
    if event.side == "player" then return event.slot, nil end
    return nil, event.slot
  elseif event and (event.type == "core_damage" or event.type == "core_exposed") then
    if event.side == "player" then return "core", nil end
    return nil, "core"
  end
  return nil, nil
end

-- A slot as the part's id, which is how the host knows a part.
local function part_id(s, side, slot)
  if slot == nil or slot == "core" then return slot end
  return creature(s, side).parts[slot].id
end

local function inspect_view(s)
  local side = s.inspect
  local state = status(s.run, side)
  local drawn = figure(s, side, state)
  for i, slot in ipairs(s.slots) do
    local part = state.parts[slot]
    local health = part.destroyed and "broken"
      or string.format("%d/%d", part.health, part.max_health)
    drawn.names[i] = drawn.names[i] .. " " .. health
  end
  return {
    title = owner(s, side),
    status = string.format("CORE %d/%d", state.core_health, state.core_max),
    footer = "L/R: yours or theirs  B: back",
    actions = {},
    focus = 0,
    figure = drawn,
  }
end

function screen.view(s)
  if s.inspect then return inspect_view(s) end
  local message, panel = message_and_panel(s)
  local mine, theirs = marks(s)
  return {
    title = s.title,
    status = "",
    footer = "",
    actions = {},
    focus = 0,
    battle = {
      mine = combatant(s, "player", part_id(s, "player", mine)),
      theirs = combatant(s, "foe", part_id(s, "foe", theirs)),
      message = message,
      panel = panel,
    },
  }
end

return screen
