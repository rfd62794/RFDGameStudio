-- chimera_scrapyard/stage_fight.lua — the left/right stage fight: pure rules only.
-- Lua 5.3/5.4 common subset. Every name, number and order comes from the parsed
-- stage_fight.yaml the caller passes to new_fight; this file holds no content.
-- No I/O, no math.random: the seed rides in the state for later use, unused today.
-- State in, state out: a refusal returns the same state and one "invalid" event,
-- as logic.lua does. The state is a plain table that can be saved and restored
-- mid-fight and continue identically.

local SLOTS = { "head", "chest", "left_arm", "right_arm", "left_leg", "right_leg" }

local function copy(t)
  if type(t) ~= "table" then return t end
  local c = {}
  for k, v in pairs(t) do c[k] = copy(v) end
  return c
end

local function refuse(state, action, reason)
  return { state = state, events = { { type = "invalid", action = action, reason = reason } } }
end

local function add(events, ev)
  events[#events + 1] = ev
end

local function other(side)
  if side == "player" then return "foe" end
  return "player"
end

-- ---- lookups ---------------------------------------------------------------

local function player_card_def(data, id)
  for _, c in ipairs(data.cards) do
    if c.id == id then return c end
  end
  return nil
end

local function card_def(data, id)
  local c = player_card_def(data, id)
  if c ~= nil then return c end
  for _, f in ipairs(data.foe_cards or {}) do
    if f.id == id then return f end
  end
  return nil
end

local function find_part(body, part_id)
  for _, slot in ipairs(SLOTS) do
    local p = body.parts[slot]
    if p ~= nil and p.id == part_id then return p, slot end
  end
  return nil
end

local function alive(part)
  return part ~= nil and not part.broken
end

local function first_alive(body, slots)
  for _, s in ipairs(slots) do
    if alive(body.parts[s]) then return s end
  end
  return nil
end

-- ---- the foe's stance --------------------------------------------------------

local function foe_pattern(state)
  return state.data.foes[state.foe_id].pattern
end

-- The pattern row the foe resolves on `turn` (1-based).
local function pattern_row(state, turn)
  local pat = foe_pattern(state)
  return pat[((turn - 1) % #pat) + 1]
end

-- The height the foe guards on `turn` (1-based). During take_card resolution
-- `s.turn` is already the turn being resolved; foe_stance asks for turn + 1.
local function guard_at(state, turn)
  return pattern_row(state, turn).guard
end

-- ---- routing -----------------------------------------------------------------

-- The slot a blow of `height` lands on: the first standing slot of the height's
-- routing, else mid (a height with nothing left routes to mid), else the core
-- once the chest is gone.
local function route_slot(state, body, height)
  local order = state.data.routing[height]
  if order ~= nil then
    local s = first_alive(body, order)
    if s ~= nil then return s end
  end
  if alive(body.parts.chest) then return "chest" end
  return "core"
end

-- A guarded blow lands on an arm; with no arm left, on the routed slot.
local function guarded_slot(state, body, height)
  local s = first_alive(body, state.data.guard_slot_order)
  if s ~= nil then return s end
  return route_slot(state, body, height)
end

-- ---- using a card --------------------------------------------------------------

-- Can `side` use card `def` right now? Returns: usable, reason
local function usable_now(state, side, def, at_resolution)
  if state.phase ~= "fight" then return false, "no fight in progress" end
  local me = state[side]
  if def.part ~= nil then
    local p = find_part(me, def.part)
    if p == nil then return false, "part missing" end
    if p.broken then return false, "part broken" end
  end
  local left = me.uses[def.id]
  if left ~= nil and left == 0 then return false, "no uses left" end
  local eff = def.effect
  if at_resolution and eff ~= nil and eff.name == "repair" then
    local p = find_part(me, def.part)
    if p.health >= p.max_health then return false, "nothing to repair" end
  end
  return true, nil
end

-- The foe's card for this turn: its pattern row's card, or bump when that card's
-- part is broken or its uses are spent.
local function foe_card_for(state, turn)
  local def = card_def(state.data, pattern_row(state, turn).card)
  if def ~= nil and usable_now(state, "foe", def) then return def end
  return card_def(state.data, "bump")
end

-- One attack of `def` from `side` into the other side, in place on `s`.
local function resolve_attack(s, side, def, events)
  local opp_side = other(side)
  local opp = s[opp_side]
  local height = def.height
  local amount = def.power
  local guarded = opp_side == "foe" and guard_at(s, s.turn) == height
  local slot
  if guarded then
    slot = guarded_slot(s, opp, height)
    amount = math.max(1, (def.power * s.data.guarded_pct) // 100)
  else
    slot = route_slot(s, opp, height)
  end
  local blocked = (opp.block or 0) > 0
  if blocked then
    amount = math.max(1, (amount * opp.block) // 100)
    opp.block = 0
  end
  add(events, { type = "blow", side = side, card = def.id, height = height, slot = slot,
                amount = amount })
  if guarded then
    add(events, { type = "guarded", side = opp_side, height = height, slot = slot })
  end
  if blocked then
    add(events, { type = "blocked", side = opp_side, amount = amount })
  end
  if slot == "core" then
    opp.core = math.max(0, opp.core - amount)
    add(events, { type = "core_damage", side = opp_side, amount = amount, core = opp.core })
    return
  end
  local part = opp.parts[slot]
  part.health = math.max(0, part.health - amount)
  if part.health <= 0 and not part.broken then
    part.broken = true
    add(events, { type = "part_broken", side = opp_side, slot = slot })
    if slot == "chest" and not opp.core_open then
      opp.core_open = true
      add(events, { type = "core_opened", side = opp_side })
    end
  end
end

-- One defend card (block halves the foe's next blow; repair mends its own part).
local function resolve_defend(s, side, def, events)
  local me = s[side]
  local eff = def.effect
  if eff == nil then return end
  if eff.name == "block" then
    me.block = eff.value
  elseif eff.name == "repair" then
    local p = find_part(me, def.part)
    local before = p.health
    p.health = math.min(p.max_health, p.health + eff.value)
    add(events, { type = "repair", side = side, slot = "chest", amount = p.health - before })
  end
end

local function fight_over(s, events)
  if s.foe.core <= 0 then
    s.phase = "won"
    add(events, { type = "fight_over", result = "won", turn = s.turn })
    return true
  end
  if s.player.core <= 0 then
    s.phase = "lost"
    add(events, { type = "fight_over", result = "lost", turn = s.turn })
    return true
  end
  return false
end

-- ---- the module's calls --------------------------------------------------------

-- A fight between the player's parts and one named foe.
-- data: parsed stage_fight.yaml. part_defs: the parts list of data.yaml.
-- player_part_ids: the player's part ids; a slot with no id stays empty.
-- Returns: { state, events }
function new_fight(data, part_defs, player_part_ids, foe_id, seed)
  local foe_data = data.foes[foe_id]
  if foe_data == nil then error("new_fight: unknown foe " .. tostring(foe_id)) end
  local defs = {}
  for _, d in ipairs(part_defs) do defs[d.id] = d end
  local function body(part_ids, core)
    local b = { parts = {}, core = core, core_max = core, core_open = false, block = 0, uses = {} }
    for _, pid in ipairs(part_ids) do
      local def = defs[pid]
      if def == nil then error("new_fight: unknown part " .. tostring(pid)) end
      b.parts[def.slot] = { id = pid, health = def.health, max_health = def.health,
                            broken = false }
    end
    return b
  end
  local state = {
    data = data, seed = seed, turn = 0, phase = "fight", foe_id = foe_id,
    player = body(player_part_ids, data.player.core),
    foe = body(foe_data.parts, foe_data.core),
  }
  for _, c in ipairs(data.cards) do state.player.uses[c.id] = c.uses end
  for _, row in ipairs(foe_pattern(state)) do
    local c = card_def(data, row.card)
    if c ~= nil then state.foe.uses[c.id] = c.uses end
  end
  state.foe.uses.bump = card_def(data, "bump").uses
  return { state = state, events = { { type = "fight_begin", foe = foe_id } } }
end

-- The eight card rows in display order, each with `usable` and a `reason` when not.
function cards(state)
  local out = {}
  for _, def in ipairs(state.data.cards) do
    local row = { id = def.id, name = def.name, column = def.column, height = def.height,
                  power = def.power, uses_left = state.player.uses[def.id] }
    local ok, reason = usable_now(state, "player", def)
    row.usable = ok
    if not ok then row.reason = reason end
    out[#out + 1] = row
  end
  return out
end

-- The height the foe guards this turn, or nil when no fight is running.
function foe_stance(state)
  if state.phase ~= "fight" then return nil end
  return guard_at(state, state.turn + 1)
end

-- Resolve the player's card and the foe's pattern card for one turn.
-- Higher priority strikes first; a tie goes to the player.
-- Returns: { state, events } — a refusal returns the same state and one "invalid" event.
function take_card(state, card_id)
  if state.phase ~= "fight" then return refuse(state, card_id, "no fight in progress") end
  local def = player_card_def(state.data, card_id)
  if def == nil then return refuse(state, card_id, "unknown card") end
  local ok, reason = usable_now(state, "player", def)
  if not ok then return refuse(state, card_id, reason) end

  local s = copy(state)
  s.turn = s.turn + 1
  local events = {}
  add(events, { type = "turn_start", turn = s.turn })

  local fdef = foe_card_for(s, s.turn)
  local acts = {
    { side = "player", def = def },
    { side = "foe", def = fdef },
  }
  if (fdef.priority or 0) > (def.priority or 0) then
    acts[1], acts[2] = acts[2], acts[1]
  end
  for _, a in ipairs(acts) do
    local me = s[a.side]
    -- check again as the card resolves: an earlier blow this turn may have
    -- broken its part. The foe falls back to bump; the player's card is lost.
    local def = a.def
    local ok, reason = usable_now(s, a.side, def, true)
    if not ok then
      if a.side == "foe" then
        def = card_def(s.data, "bump")
      else
        add(events, { type = "action_lost", side = a.side, card = def.id, reason = reason })
        def = nil
      end
    end
    if def ~= nil then
      add(events, { type = "card", side = a.side, id = def.id })
      local left = me.uses[def.id]
      if left ~= nil and left > 0 then me.uses[def.id] = left - 1 end
      if (def.power or 0) > 0 then
        resolve_attack(s, a.side, def, events)
      else
        resolve_defend(s, a.side, def, events)
      end
      if fight_over(s, events) then break end
    end
  end
  return { state = s, events = events }
end
