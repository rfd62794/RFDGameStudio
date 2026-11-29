-- chimera_scrapyard/logic.lua — stage 1: one fight with salvage (rules only)
-- Pure functions, Lua 5.3/5.4 common subset. All randomness comes from seeds
-- held in the state; the same state and inputs always give the same result.
-- Uses engine/systems/combat.lua and engine/systems/inventory.lua.

local SLOTS = { "head", "chest", "left_arm", "right_arm", "left_leg", "right_leg" }
local LIMBS = { "left_arm", "right_arm", "left_leg", "right_leg" }
local LEGS = { "left_leg", "right_leg" }
local MAX_TURNS = 60

-- Mirrors data.yaml#parts (a test keeps the two in step).
local PARTS = {
  { id = "head_basic", name = "Cracked Skull", slot = "head", health = 30, accuracy = 35, endurance = 8, power = 5, speed = 5 },
  { id = "head_tactical", name = "Tactical Visor", slot = "head", health = 30, accuracy = 55, endurance = 10, power = 5, speed = 5 },
  { id = "head_iron", name = "Iron Dome", slot = "head", health = 30, accuracy = 30, endurance = 20, power = 5, speed = 5 },
  { id = "chest_basic", name = "Ribcage Plating", slot = "chest", health = 45, accuracy = 5, endurance = 40, power = 8, speed = 5 },
  { id = "chest_heavy", name = "Blast Shield Torso", slot = "chest", health = 45, accuracy = 5, endurance = 65, power = 12, speed = 0 },
  { id = "chest_light", name = "Carbon Mesh", slot = "chest", health = 45, accuracy = 8, endurance = 30, power = 5, speed = 8 },
  { id = "arm_basic", name = "Scrap Arm", slot = "left_arm", health = 40, accuracy = 3, endurance = 5, power = 30, speed = 3 },
  { id = "arm_pile", name = "Pile Driver", slot = "right_arm", health = 40, accuracy = 3, endurance = 5, power = 50, speed = 0 },
  { id = "arm_grab", name = "Grapple Claw", slot = "left_arm", health = 40, accuracy = 10, endurance = 5, power = 40, speed = 3 },
  { id = "leg_basic", name = "Salvage Leg", slot = "left_leg", health = 40, accuracy = 3, endurance = 5, power = 5, speed = 30 },
  { id = "leg_sprint", name = "Sprint Coil", slot = "right_leg", health = 40, accuracy = 3, endurance = 5, power = 3, speed = 55 },
  { id = "leg_stomp", name = "Stomp Boot", slot = "left_leg", health = 40, accuracy = 3, endurance = 8, power = 12, speed = 35 },
}

local STARTER_IDS = {
  head = "head_basic", chest = "chest_basic",
  left_arm = "arm_basic", right_arm = "arm_pile",
  left_leg = "leg_basic", right_leg = "leg_sprint",
}

local function copy(t)
  if type(t) ~= "table" then return t end
  local c = {}
  for k, v in pairs(t) do c[k] = copy(v) end
  return c
end

local function mix(a, b)
  local x = (math.floor(a) * 1103515245 + math.floor(b) * 12345 + 54321) % 2147483648
  x = (x * 1103515245 + 12345) % 2147483648
  x = (x * 1103515245 + 12345) % 2147483648
  return x
end

local function make_part(def)
  local p = copy(def)
  p.max_health = def.health
  p.is_destroyed = false
  return p
end

local function part_def(part_id)
  for _, d in ipairs(PARTS) do
    if d.id == part_id then return d end
  end
  return nil
end

local function alive(part)
  return part ~= nil and not is_part_destroyed(part)
end

local function is_limb(slot)
  for _, s in ipairs(LIMBS) do
    if s == slot then return true end
  end
  return false
end

local function can_attack(c, slot)
  return is_limb(slot) and alive(c.parts[slot]) and (c.parts[slot].power or 0) > 0
end

local function side_out(c)
  if not alive(c.parts.chest) then return true end
  for _, s in ipairs(LIMBS) do
    if can_attack(c, s) then return false end
  end
  return true
end

local function leg_speed(c)
  local total = 0
  for _, s in ipairs(LEGS) do
    if alive(c.parts[s]) then total = total + (c.parts[s].speed or 0) end
  end
  return total
end

local function attacker_stats(c, slot)
  local acc = c.parts[slot].accuracy or 0
  if alive(c.parts.head) then acc = acc + (c.parts.head.accuracy or 0) end
  return { accuracy = acc, speed = leg_speed(c) }
end

local function defender_stats(c)
  local sp = leg_speed(c)
  return { agility = sp // 4, speed = sp }
end

local function armor_of(part)
  return (part.endurance or 0) // 4
end

local function damage_of(c, slot, target_part)
  local calc = calculate_damage(
    { attack_power = c.parts[slot].power },
    { armor = armor_of(target_part) })
  return calc.penetrated
end

-- Starting creature and an empty salvage bag.
-- Returns: state
function new_run(seed)
  local parts = {}
  for _, slot in ipairs(SLOTS) do
    parts[slot] = make_part(part_def(STARTER_IDS[slot]))
  end
  return {
    seed = seed,
    fight_no = 0,
    turn_no = 0,
    phase = "idle",
    player = { parts = parts },
    foe = nil,
    bag = { items = {} },
    salvaged = false,
  }
end

-- A random opponent, one part per slot. Depends on state.seed and state.fight_no
-- (the fight about to start is fight_no + 1) and never changes the state.
-- Returns: creature { parts }
function generate_foe(state)
  local parts = {}
  for i, slot in ipairs(SLOTS) do
    local options = {}
    for _, d in ipairs(PARTS) do
      if d.slot == slot then options[#options + 1] = d end
    end
    local r = mix(mix(state.seed, state.fight_no + 1), i)
    parts[slot] = make_part(options[(r // 256) % #options + 1])
  end
  return { parts = parts }
end

-- Start the next fight: repairs the player, adds a foe from generate_foe.
-- Returns: state
function begin_fight(state)
  local s = copy(state)
  s.foe = generate_foe(state)
  s.fight_no = state.fight_no + 1
  s.turn_no = 0
  s.phase = "fight"
  s.salvaged = false
  for _, slot in ipairs(SLOTS) do
    local p = s.player.parts[slot]
    p.health = p.max_health
    p.is_destroyed = false
  end
  return s
end

-- Hit chance (percent) and damage for the player's attack on a foe part.
-- Returns: { hit_chance, damage, glancing_damage } or { error = "..." }
function preview_attack(state, attacker_slot, target_slot)
  if state.phase ~= "fight" then return { error = "no fight in progress" } end
  if not can_attack(state.player, attacker_slot) then return { error = "attacker cannot attack" } end
  local target = state.foe.parts[target_slot]
  if not alive(target) then return { error = "invalid target" } end
  local calc = resolve_hit(attacker_stats(state.player, attacker_slot), defender_stats(state.foe), 0)
  local dmg = damage_of(state.player, attacker_slot, target)
  return { hit_chance = calc.chance, damage = dmg, glancing_damage = dmg // 2 }
end

local function strike(att, def, slot, target_slot, seed, side, events)
  local target = def.parts[target_slot]
  local res = resolve_hit(attacker_stats(att, slot), defender_stats(def), seed)
  local ev = { type = "attack", side = side, attacker_slot = slot, target_slot = target_slot,
               hit = res.hit, glancing = res.glancing, chance = res.chance, roll = res.roll, damage = 0 }
  if res.hit then
    local dmg = damage_of(att, slot, target)
    if res.glancing then dmg = dmg // 2 end
    def.parts[target_slot] = apply_damage(target, dmg)
    ev.damage = dmg
    ev.target_health = def.parts[target_slot].health
    ev.destroyed = def.parts[target_slot].is_destroyed
  end
  events[#events + 1] = ev
end

local function foe_choice(foe, player, seed)
  local best, best_power = nil, -1
  for _, slot in ipairs(LIMBS) do
    if can_attack(foe, slot) and foe.parts[slot].power > best_power then
      best, best_power = slot, foe.parts[slot].power
    end
  end
  local r = mix(seed, 7)
  local target = "chest"
  if (r // 256) % 2 == 1 then
    local pool = {}
    for _, slot in ipairs(SLOTS) do
      if alive(player.parts[slot]) then pool[#pool + 1] = slot end
    end
    target = pool[(r // 4096) % #pool + 1]
  end
  return best, target
end

-- Resolve the player's attack, then the foe's reply (if the foe still stands).
-- Returns: { state, events } — an invalid request returns the same state and one "invalid" event.
function take_turn(state, attacker_slot, target_slot)
  local events = {}
  if state.phase ~= "fight" then
    return { state = state, events = { { type = "invalid", reason = "no fight in progress" } } }
  end
  if not can_attack(state.player, attacker_slot) then
    return { state = state, events = { { type = "invalid", reason = "attacker cannot attack" } } }
  end
  if not alive(state.foe.parts[target_slot]) then
    return { state = state, events = { { type = "invalid", reason = "invalid target" } } }
  end

  local s = copy(state)
  s.turn_no = state.turn_no + 1
  local base = mix(s.seed, s.fight_no * 1000 + s.turn_no)

  strike(s.player, s.foe, attacker_slot, target_slot, mix(base, 1), "player", events)

  if not side_out(s.foe) then
    local slot, target = foe_choice(s.foe, s.player, mix(base, 2))
    strike(s.foe, s.player, slot, target, mix(base, 3), "foe", events)
  end

  if side_out(s.foe) then
    s.phase = "won"
  elseif side_out(s.player) or s.turn_no >= MAX_TURNS then
    s.phase = "lost"
  end
  if s.phase ~= "fight" then
    events[#events + 1] = { type = "fight_over", result = s.phase }
  end
  return { state = s, events = events }
end

-- After a win: move one undestroyed foe part into the bag (once per fight).
-- Returns: state (unchanged if the request is invalid)
function salvage(state, slot)
  if state.phase ~= "won" or state.salvaged then return state end
  local part = state.foe.parts[slot]
  if not alive(part) then return state end
  local s = copy(state)
  s.bag = add_item(s.bag, copy(part))
  s.salvaged = true
  return s
end

-- Swap a bagged part into its slot; the replaced part goes to the bag.
-- The incoming part is fully repaired. Returns: state (unchanged if not in the bag).
function equip(state, part_id)
  if not has_item(state.bag, part_id) then return state end
  local incoming
  for _, it in ipairs(state.bag.items) do
    if it.id == part_id then incoming = copy(it); break end
  end
  local s = copy(state)
  local bag = remove_item(s.bag, part_id)
  local old = s.player.parts[incoming.slot]
  incoming.health = incoming.max_health
  incoming.is_destroyed = false
  old.health = old.max_health
  old.is_destroyed = false
  s.player.parts[incoming.slot] = incoming
  s.bag = add_item(bag, old)
  return s
end
