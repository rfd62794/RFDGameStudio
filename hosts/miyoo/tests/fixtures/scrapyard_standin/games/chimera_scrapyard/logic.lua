-- STAND-IN, NOT THE GAME. A small substitute for the Chimera Scrapyard battle
-- rules, kept only so the Miyoo screen can be built and tested against the
-- interface in the battle moves directive before the real rules exist. Its
-- numbers are not balanced and it is never packaged. Delete this fixture when
-- games/chimera_scrapyard provides the interface.

local SLOTS = { "head", "chest", "left_arm", "right_arm", "left_leg", "right_leg" }

local MOVES = {
  headbutt = { name = "Headbutt", kind = "strike", power = 10, accuracy = 85, uses = 10 },
  lock = { name = "Target Lock", kind = "guard", power = 0, accuracy = 100, uses = 3 },
  brace = { name = "Brace", kind = "guard", power = 0, accuracy = 100, uses = 4 },
  plate = { name = "Patch Plate", kind = "guard", power = 0, accuracy = 100, uses = 2 },
  bulwark = { name = "Bulwark", kind = "guard", power = 0, accuracy = 100, uses = 3 },
  slip = { name = "Slip", kind = "guard", power = 0, accuracy = 100, uses = 3 },
  rake = { name = "Rake", kind = "strike", power = 14, accuracy = 90, uses = 12 },
  slam = { name = "Piston Slam", kind = "strike", power = 34, accuracy = 70, uses = 3 },
  pinch = { name = "Pinch", kind = "strike", power = 16, accuracy = 85, uses = 10 },
  hold = { name = "Hold", kind = "utility", power = 0, accuracy = 80, uses = 3 },
  kick = { name = "Kick", kind = "strike", power = 12, accuracy = 90, uses = 12 },
  stomp = { name = "Stomp", kind = "strike", power = 18, accuracy = 75, uses = 6 },
  dash = { name = "Dash", kind = "strike", power = 10, accuracy = 95, uses = 8 },
  ram = { name = "Ram", kind = "strike", power = 8, accuracy = 90, uses = 0 },
}

local PARTS = {
  { id = "head_basic", name = "Cracked Skull", slot = "head", health = 30, endurance = 8, moves = { "headbutt" } },
  { id = "head_tactical", name = "Tactical Visor", slot = "head", health = 30, endurance = 10, moves = { "lock" } },
  { id = "head_iron", name = "Iron Dome", slot = "head", health = 30, endurance = 20, moves = { "brace" } },
  { id = "chest_basic", name = "Ribcage Plating", slot = "chest", health = 45, endurance = 40, moves = { "plate" } },
  { id = "chest_heavy", name = "Blast Shield Torso", slot = "chest", health = 45, endurance = 65, moves = { "bulwark" } },
  { id = "chest_light", name = "Carbon Mesh", slot = "chest", health = 45, endurance = 30, moves = { "slip" } },
  { id = "arm_basic", name = "Scrap Arm", slot = "left_arm", health = 40, endurance = 5, moves = { "rake" } },
  { id = "arm_pile", name = "Pile Driver", slot = "right_arm", health = 40, endurance = 5, moves = { "slam" } },
  { id = "arm_grab", name = "Grapple Claw", slot = "left_arm", health = 40, endurance = 5, moves = { "pinch", "hold" } },
  { id = "leg_basic", name = "Salvage Leg", slot = "left_leg", health = 40, endurance = 5, moves = { "kick" } },
  { id = "leg_sprint", name = "Sprint Coil", slot = "right_leg", health = 40, endurance = 5, moves = { "dash" } },
  { id = "leg_stomp", name = "Stomp Boot", slot = "left_leg", health = 40, endurance = 8, moves = { "stomp" } },
}

local SKILLS = {
  { id = "patch", name = "Patch", kind = "skill", uses = 2 },
  { id = "overclock", name = "Overclock", kind = "skill", uses = 2 },
}

local STARTERS = { "head_basic", "chest_basic", "arm_basic", "arm_pile", "leg_basic", "leg_sprint" }

local function copy(t)
  if type(t) ~= "table" then return t end
  local c = {}
  for k, v in pairs(t) do c[k] = copy(v) end
  return c
end

local function mix(a, b)
  local x = (math.floor(a) * 1103515245 + math.floor(b) * 12345 + 54321) % 2147483648
  x = (x * 1103515245 + 12345) % 2147483648
  return (x * 1103515245 + 12345) % 2147483648
end

local function definition(id)
  for _, d in ipairs(PARTS) do
    if d.id == id then return d end
  end
end

local function made(d)
  local used = {}
  for _, move in ipairs(d.moves) do used[move] = MOVES[move].uses end
  return {
    id = d.id, name = d.name, slot = d.slot, endurance = d.endurance,
    health = d.health, max_health = d.health, destroyed = false, moves = d.moves, left = used,
  }
end

local function repaired(c)
  local parts = {}
  for _, slot in ipairs(SLOTS) do parts[slot] = made(definition(c.parts[slot].id)) end
  local core = 60 + parts.chest.endurance
  return { parts = parts, core = core, core_max = core }
end

function new_run(seed)
  local parts = {}
  for i, slot in ipairs(SLOTS) do parts[slot] = made(definition(STARTERS[i])) end
  return {
    seed = seed, fight_no = 0, turn_no = 0, phase = "idle",
    player = repaired({ parts = parts }), foe = nil,
    bag = {}, salvaged = false, skills = { patch = 2, overclock = 2 }, boost = false,
  }
end

function generate_foe(state)
  local parts = {}
  for i, slot in ipairs(SLOTS) do
    local options = {}
    for _, d in ipairs(PARTS) do
      if d.slot == slot then options[#options + 1] = d end
    end
    local r = mix(mix(state.seed, state.fight_no + 1), i)
    parts[slot] = made(options[(r // 256) % #options + 1])
  end
  return repaired({ parts = parts })
end

function begin_fight(state)
  local s = copy(state)
  s.player = repaired(s.player)
  s.foe = generate_foe(state)
  s.fight_no, s.turn_no, s.phase, s.salvaged = state.fight_no + 1, 0, "fight", false
  s.skills, s.boost = { patch = 2, overclock = 2 }, false
  return s
end

local function creature(state, side)
  if side == "player" then return state.player end
  return state.foe
end

function status(state, side)
  local c = creature(state, side)
  local parts = {}
  for _, slot in ipairs(SLOTS) do
    local p = c.parts[slot]
    parts[slot] = { health = p.health, max_health = p.max_health, destroyed = p.destroyed }
  end
  return { core_health = c.core, core_max = c.core_max, exposed = c.parts.chest.destroyed, parts = parts }
end

local function listed(id, slot, left)
  local m = MOVES[id]
  local usable = m.uses == 0 or left > 0
  return {
    id = id, name = m.name, source_slot = slot, kind = m.kind, power = m.power,
    accuracy = m.accuracy, uses_left = left, uses_max = m.uses, usable = usable,
    reason = not usable and "No uses left." or nil,
  }
end

function list_moves(state, side)
  local c, out = creature(state, side), {}
  for _, slot in ipairs(SLOTS) do
    local p = c.parts[slot]
    if not p.destroyed then
      for _, id in ipairs(p.moves) do out[#out + 1] = listed(id, slot, p.left[id]) end
    end
  end
  out[#out + 1] = listed("ram", nil, 0)
  return out
end

function list_skills(state)
  local out = {}
  for _, skill in ipairs(SKILLS) do
    local left = state.skills[skill.id]
    out[#out + 1] = {
      id = skill.id, name = skill.name, kind = skill.kind, uses_left = left, uses_max = skill.uses,
      power = 0, accuracy = 100, usable = left > 0, reason = left <= 0 and "No uses left." or nil,
    }
  end
  return out
end

-- Damage to the part and to the core of a hit of `power` on `slot`.
local function damage(c, slot, power)
  if slot == "core" then return 0, power end
  local p = c.parts[slot]
  local share = slot == "chest" and 50 or 20
  local taken = math.min(power, p.health)
  local core = taken * share // 100 + (power - taken)
  if taken >= p.health then core = core + 10 end
  return taken, core
end

local function targets_for(state, side, action)
  local out = {}
  if action == "overclock" or (MOVES[action] and MOVES[action].kind == "guard") then return out end
  if action == "patch" then
    for _, slot in ipairs(SLOTS) do
      local p = creature(state, side).parts[slot]
      local allowed = not p.destroyed and p.health < p.max_health
      out[#out + 1] = {
        target = slot, hit_chance = 100, part_damage = 0, core_damage = 0, allowed = allowed,
        reason = not allowed and "Not damaged." or nil,
      }
    end
    return out
  end
  local move = MOVES[action]
  local other = creature(state, side == "player" and "foe" or "player")
  for _, slot in ipairs(SLOTS) do
    local p = other.parts[slot]
    local part, core = damage(other, slot, move.power)
    out[#out + 1] = {
      target = slot, hit_chance = move.accuracy, part_damage = part, core_damage = core,
      allowed = not p.destroyed, reason = p.destroyed and "Already destroyed." or nil,
    }
  end
  local exposed = other.parts.chest.destroyed
  out[#out + 1] = {
    target = "core", hit_chance = move.accuracy, part_damage = 0, core_damage = move.power,
    allowed = exposed, reason = not exposed and "The core is not exposed." or nil,
  }
  return out
end

function list_targets(state, move_id)
  return targets_for(state, "player", move_id)
end

local function note(events, event)
  events[#events + 1] = event
end

local function act(s, side, id, target, seed, events)
  local mine = creature(s, side)
  local other_side = side == "player" and "foe" or "player"
  local other = creature(s, other_side)
  if id == "patch" or id == "overclock" then
    s.skills[id] = s.skills[id] - 1
    note(events, { type = "skill", side = side, id = id, clip = "skill" })
    if id == "patch" then
      local p = mine.parts[target]
      p.health = math.min(p.max_health, p.health + 15)
      note(events, { type = "status_applied", side = side, status = "patched" })
    else
      s.boost = true
      mine.core = mine.core - 3
      note(events, { type = "core_damage", side = side, damage = 3, health = mine.core })
    end
    return
  end
  local move, source = MOVES[id], nil
  for _, slot in ipairs(SLOTS) do
    local p = mine.parts[slot]
    if p.left[id] and not p.destroyed then
      source = slot
      if move.uses > 0 then p.left[id] = p.left[id] - 1 end
    end
  end
  note(events, {
    type = "move", side = side, id = id, source_slot = source, target = target, kind = move.kind,
    clip = move.kind == "guard" and "guard" or "attack_melee",
  })
  if id == "ram" then mine.core = mine.core - 3 end
  if move.kind == "guard" then
    note(events, { type = "status_applied", side = side, status = "guarding" })
    return
  end
  if (mix(seed, 3) // 65536) % 100 >= move.accuracy then
    note(events, { type = "miss", side = side })
    return
  end
  local power = move.power
  if s.boost and side == "player" then power = power + 8 end
  local part, core = damage(other, target, power)
  if target ~= "core" then
    local p = other.parts[target]
    p.health = p.health - part
    note(events, { type = "part_damage", side = other_side, slot = target, damage = part, health = p.health })
    if p.health <= 0 and not p.destroyed then
      p.destroyed = true
      note(events, { type = "part_destroyed", side = other_side, slot = target })
      if target == "chest" then note(events, { type = "core_exposed", side = other_side }) end
    end
  end
  if core > 0 then
    other.core = math.max(0, other.core - core)
    note(events, { type = "core_damage", side = other_side, damage = core, health = other.core })
  end
end

function take_turn(state, action_id, target)
  if state.phase ~= "fight" then
    return { state = state, events = { { type = "invalid", reason = "No fight." } } }
  end
  local s = copy(state)
  s.turn_no, s.boost = state.turn_no + 1, false
  local seed = mix(s.seed, s.fight_no * 1000 + s.turn_no)
  local events = { { type = "turn_start" } }
  act(s, "player", action_id, target, mix(seed, 1), events)
  if s.foe.core > 0 and s.player.core > 0 then
    -- The foe uses its strongest usable strike on a part the seed picks.
    local best = nil
    for _, move in ipairs(list_moves(s, "foe")) do
      if move.usable and move.kind == "strike" and (not best or move.power > best.power) then
        best = move
      end
    end
    local open = {}
    for _, t in ipairs(targets_for(s, "foe", best.id)) do
      if t.allowed then open[#open + 1] = t.target end
    end
    act(s, "foe", best.id, open[(mix(seed, 2) // 256) % #open + 1], mix(seed, 4), events)
  end
  if s.foe.core <= 0 then
    s.phase = "won"
  elseif s.player.core <= 0 or s.turn_no >= 60 then
    s.phase = "lost"
  end
  if s.phase ~= "fight" then note(events, { type = "fight_over", result = s.phase }) end
  return { state = s, events = events }
end

function salvage(state, slot)
  if state.phase ~= "won" or state.salvaged then return state end
  local part = state.foe.parts[slot]
  if not part or part.destroyed then return state end
  local s = copy(state)
  s.bag[#s.bag + 1] = part.id
  s.salvaged = true
  return s
end

function equip(state, part_id)
  for i, id in ipairs(state.bag) do
    if id == part_id then
      local s = copy(state)
      local d = definition(id)
      table.remove(s.bag, i)
      s.bag[#s.bag + 1] = s.player.parts[d.slot].id
      s.player.parts[d.slot] = made(d)
      return s
    end
  end
  return state
end
